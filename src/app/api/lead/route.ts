import { NextRequest, NextResponse, after } from "next/server";
import { createHash } from "crypto";
import { z } from "zod";
import { supabase } from "@/lib/supabase-server";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { geocodeAddress } from "@/lib/geocode";
import { nearestZone } from "@/lib/zones";
import { markChanged } from "@/lib/crm-changes";
import { leadByNumber } from "@/lib/lead-lookup";
import { sendWelcome } from "@/lib/whatsapp-send";

// The only sources the public form may claim. Anything else is recorded as
// "Website", so a crafted request can't mislabel where a lead came from.
// "Aria Chat" is the chat's old name, still sent by pages opened before the rename.
const ALLOWED_SOURCES = ["Website", "Sakhii Chat", "Aria Chat"];

// Form field → CRM column, with the label used in the submission note.
const FORM_FIELDS = [
    ["service", "service_required", "Service"],
    ["babyStatus", "baby_status", "Baby status"],
    ["hospitalName", "hospital_name", "Hospital"],
    ["birthStageStatus", "baby_birth_stage_status", "Birth stage"],
    ["babyAge", "baby_age", "Baby age"],
    ["currentWeight", "current_weight", "Weight"],
    ["address", "address", "Address"],
    ["shiftType", "preferred_shift", "Shift"],
    ["shiftHours", "shift_hours_count", "Shift hours"],
    ["shiftTime", "shift_time", "Shift time"],
    ["careStartDate", "care_start_date", "Care start"],
    ["serviceDays", "service_days", "Service days"],
] as const;
const NUMERIC_COLUMNS = new Set<string>(["shift_hours_count", "service_days"]);
const isEmpty = (v: unknown) => v == null || v === "" || v === "Unknown";

function sha256(value: string): string {
    return createHash("sha256").update(value.trim().toLowerCase()).digest("hex");
}

// Indian mobile in the digits-with-country-code form Meta expects. Take the last
// ten digits first: the raw input may already carry 91 or +91, and prefixing
// again produced 91919741759254, whose hash matched nobody.
function normalizePhoneForMeta(raw: string): string {
    return `91${raw.replace(/\D/g, "").slice(-10)}`;
}

async function sendFacebookCAPIEvent(events: object[]) {
    const pixelId = process.env.FACEBOOK_PIXEL_ID;
    const accessToken = process.env.FACEBOOK_ACCESS_TOKEN;
    if (!pixelId || !accessToken) {
        // Silence here means every server-side conversion is lost with no trace,
        // which is indistinguishable from the integration working.
        console.warn("[CAPI] FACEBOOK_PIXEL_ID or FACEBOOK_ACCESS_TOKEN missing — server events not sent");
        return;
    }
    try {
        const res = await fetch(`https://graph.facebook.com/v21.0/${pixelId}/events`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(5000),
            body: JSON.stringify({
                data: events,
                access_token: accessToken,
                // Set FACEBOOK_TEST_EVENT_CODE to watch events land in the Events
                // Manager test tool; unset in normal operation.
                ...(process.env.FACEBOOK_TEST_EVENT_CODE ? { test_event_code: process.env.FACEBOOK_TEST_EVENT_CODE } : {}),
            }),
        });
        // A rejected payload returns 200-with-error or 4xx and was previously
        // discarded, so an expired token looked exactly like success.
        if (!res.ok) {
            console.error("[CAPI] Meta rejected the events:", res.status, await res.text().catch(() => ""));
            return;
        }
        const json = await res.json().catch(() => null);
        if (json?.error) console.error("[CAPI] Meta returned an error:", json.error);
    } catch (err) {
        console.error("[CAPI] request failed:", err);
    }
}

// Stages a lead only reaches once it is out of play. A fresh website submission
// from the same number is a new enquiry, so these are reset to "New";
// anything mid-pipeline is left untouched so a re-submission cannot undo a rep's
// work. "Won" is deliberately absent — that record should stay won.
// (Old stage names are kept so rows not yet migrated still match.)
const DEAD_STAGES = ["Lost", "Invalid Lead", "Closed Lost", "Not Responding"];

// Timeline entry for the CRM lead drawer. Best-effort: a failure here must never
// affect the lead write itself.
async function logActivity(leadId: string, type: "created" | "note", message: string, at: Date) {
    const { error } = await supabase.from("activity_logs").insert({
        id: crypto.randomUUID(),
        lead_id: leadId,
        type,
        message,
        at: at.toISOString(),
    });
    if (error) console.error("Supabase activity log error:", error.message);
}

// Every string is length-bounded so a crafted payload cannot be used to spray
// oversized values into the sheet/CRM or as a cheap memory-pressure vector.
const short = (max: number) => z.string().max(max).optional().default("");
const LeadSchema = z.object({
    name: z.string().min(1).max(120),
    phone: z.string().min(6).max(20),
    service: short(80),
    babyStatus: short(60),
    hospitalName: short(120),
    birthStageStatus: short(80),
    babyAge: short(60),
    currentWeight: short(40),
    address: short(500),
    shiftType: short(40),
    shiftHours: short(40),
    shiftTime: short(60),
    careStartDate: short(40),
    serviceDays: short(20),
    pagePath: short(300),
    source: z.string().max(60).optional().default("Website"),
    // Shared with the browser Pixel so Meta collapses the two reports of the
    // same conversion into one instead of counting it twice.
    eventId: short(100),
    // Click id read from the fbclid query param when the cookie is not yet set.
    fbc: short(255),
    // legacy compat fields
    email: short(200),
    summary: short(2000),
});

export async function POST(req: NextRequest) {
    try {
        // Throttle form spam per IP before doing any downstream work.
        const limited = await rateLimit(`lead:${clientIp(req)}`, 20, 10 * 60_000);
        if (limited) return limited;

        // Junk from bots is the sender's mistake (400), not a server error to log
        const parsed = LeadSchema.safeParse(await req.json().catch(() => null));
        if (!parsed.success) return NextResponse.json({ success: false, error: "Please check the form and try again" }, { status: 400 });
        const lead = parsed.data;

        const now = new Date();

        // ── Write to Supabase CRM ─────────────────────────────────────────────
        // The CRM is the only place an enquiry is stored, so the form reports
        // success only once the lead row is written. A failed write returns an
        // error so the visitor retries instead of the enquiry vanishing.
        // Normalize the phone to the last 10 digits so it matches WhatsApp-sourced
        // leads, and upsert on it so one number = one record (no duplicates).
        const dbPhone = lead.phone.replace(/\D/g, "").slice(-10);
        // Set to the row that still needs coordinates; geocoded after the
        // response is sent. Left null when the row already has a pin.
        let geocodeTargetId: string | null = null;
        let saved = false;
        let newLeadId: string | null = null; // set only when this submission created the lead
        try {
            // A failed lookup throws: it would otherwise read as "new number" and
            // insert a duplicate of a lead that already exists.
            const existing = await leadByNumber<Record<string, unknown> & { id: string; stage: string }>(
                [dbPhone],
                `id, stage, name, home_lat, home_lng, ${FORM_FIELDS.map((f) => f[1]).join(", ")}`
            );

            if (existing) {
                // Anyone can submit the public form with any phone number, so it
                // never overwrites what is already on a known lead: it only fills
                // fields that are still empty. Everything submitted is kept in a
                // note on the lead's timeline for the rep to review.
                const patch: Record<string, unknown> = {
                    last_activity_at: now.toISOString(),
                    // A known number filling the form is a fresh enquiry, so it moves
                    // to the top of the Leads list.
                    lead_date: now.toISOString(),
                };
                // Bring a lead back from a dead stage. Active pipeline stages are
                // left alone so a re-submission cannot walk back a rep's work.
                if (DEAD_STAGES.includes(existing.stage)) patch.stage = "New";
                if (isEmpty(existing.name)) patch.name = lead.name;
                const submitted: string[] = [];
                for (const [field, column, label] of FORM_FIELDS) {
                    const value = lead[field];
                    if (!value) continue;
                    submitted.push(`${label}: ${value}`);
                    if (!isEmpty(existing[column])) continue;
                    patch[column] = NUMERIC_COLUMNS.has(column) ? parseInt(value) || null : value;
                }
                const { error } = await supabase.from("leads").update(patch).eq("id", existing.id);
                if (error) console.error("Supabase lead update error:", error.message);
                else saved = true;
                if (!error) {
                    const details = [`Name given: ${lead.name}`, ...submitted].join(" · ");
                    await logActivity(existing.id, "note", `Website form submitted again — ${details}`.slice(0, 2000), now);
                }
                // A WhatsApp GPS share is an exact pin; a geocoded street address
                // is an approximation, so never let one overwrite the other.
                // Only geocode an address this submission actually filled in.
                if (!error && existing.home_lat == null && existing.home_lng == null && patch.address) geocodeTargetId = existing.id;
            } else {
                const newId = crypto.randomUUID();
                const { error } = await supabase.from("leads").insert({
                    id: newId,
                    name: lead.name,
                    phone: dbPhone,
                    whatsapp: dbPhone,
                    source: ALLOWED_SOURCES.includes(lead.source) ? lead.source : "Website",
                    lead_date: now.toISOString(),
                    service_required: lead.service,
                    baby_status: lead.babyStatus || "Unknown",
                    hospital_name: lead.hospitalName || null,
                    baby_birth_stage_status: lead.birthStageStatus || null,
                    baby_age: lead.babyAge || null,
                    current_weight: lead.currentWeight || null,
                    address: lead.address || null,
                    preferred_shift: lead.shiftType || null,
                    shift_hours_count: lead.shiftHours ? parseInt(lead.shiftHours) || null : null,
                    shift_time: lead.shiftTime || null,
                    care_start_date: lead.careStartDate || null,
                    service_days: lead.serviceDays ? parseInt(lead.serviceDays) || null : null,
                    owner: "Unassigned",
                    stage: "New",
                    temperature: "Cold",
                    last_activity_at: now.toISOString(),
                    created_at: now.toISOString(),
                });
                // Race safety: concurrent insert already created it → update instead.
                if (error?.code === "23505") {
                    const { error: raceError } = await supabase
                        .from("leads")
                        .update({ last_activity_at: now.toISOString(), lead_date: now.toISOString() })
                        .eq("phone", dbPhone);
                    if (raceError) console.error("Supabase lead update error:", raceError.message);
                    else saved = true;
                } else if (error) {
                    console.error("Supabase lead insert error:", error.message);
                } else {
                    saved = true;
                    await logActivity(newId, "created", `Lead created from website form — ${lead.service || "enquiry"}`, now);
                    geocodeTargetId = newId;
                    newLeadId = newId;
                }
            }
        } catch (err) {
            console.error("Supabase lead upsert failed:", err);
        }

        if (!saved) {
            return NextResponse.json({ success: false, error: "Could not save your enquiry" }, { status: 500 });
        }

        // Open CRM tabs load the lead within seconds. After the response, so the visitor doesn't wait on it.
        after(() => markChanged(supabase));

        // ── WhatsApp welcome ──────────────────────────────────────────────────
        // New customers from the website form or the Sakhii chat, once: a known number never gets it again. The daily
        // limit is far above real traffic; it stops a script from messaging strangers through the form.
        if (newLeadId) {
            const id = newLeadId;
            after(async () => {
                const failed = (await rateLimit("lead-welcome", 100, 24 * 3600_000)) ? "Daily limit for automatic messages reached." : await sendWelcome(dbPhone, lead.babyStatus, lead.name);
                if (!failed) return;
                await logActivity(id, "note", `WhatsApp welcome message not sent: ${failed}`.slice(0, 500), new Date());
                await markChanged(supabase);
            });
        }

        // ── Locate the lead for the Nearby Staff board ────────────────────────
        // Deferred until the response has been sent: Nominatim regularly takes a
        // second or more, and that is latency the person waiting on the form
        // should not pay for a field they cannot see.
        if (geocodeTargetId && lead.address) {
            const targetId = geocodeTargetId;
            const address = lead.address;
            after(async () => {
                const point = await geocodeAddress(address);
                if (!point) return; // unplaceable address; the row keeps its null coords
                const nz = nearestZone(point.lat, point.lng);
                const { error } = await supabase
                    .from("leads")
                    .update({ home_lat: point.lat, home_lng: point.lng, ...(nz ? { zone: nz.name } : {}) })
                    .eq("id", targetId);
                if (error) console.error("Supabase lead geocode update error:", error.message);
            });
        }

        // ── Facebook Conversions API (server-side) ────────────────────────────
        const eventTime = Math.floor(now.getTime() / 1000);
        const nameParts = lead.name.trim().split(/\s+/);
        const lastName = nameParts.slice(1).join(" ");

        // The browser cookies Meta matches on. _fbp identifies the browser and
        // _fbc carries the ad click — together they are the strongest signals
        // available, and sending neither was capping match quality.
        const fbp = req.cookies.get("_fbp")?.value;
        const fbc = req.cookies.get("_fbc")?.value || lead.fbc || undefined;
        const forwardedFor = req.headers.get("x-forwarded-for");
        const clientIpAddr = forwardedFor?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || undefined;

        const userData = {
            ph: [sha256(normalizePhoneForMeta(lead.phone))],
            fn: [sha256(nameParts[0] ?? "")],
            // Omit rather than repeating the first name when there is no surname —
            // a wrong hash is worse than an absent one.
            ...(lastName ? { ln: [sha256(lastName)] } : {}),
            ...(lead.email ? { em: [sha256(lead.email)] } : {}),
            ...(fbp ? { fbp } : {}),
            ...(fbc ? { fbc } : {}),
            ...(clientIpAddr ? { client_ip_address: clientIpAddr } : {}),
            ...(req.headers.get("user-agent") ? { client_user_agent: req.headers.get("user-agent") } : {}),
        };

        // Real converting page rather than a hardcoded home page, so attribution
        // can tell which landing page produced the lead.
        const origin = req.headers.get("origin") || "https://www.cradlewell.com";
        const eventSourceUrl = lead.pagePath ? `${origin}${lead.pagePath}` : origin;

        // Same event_id on both names is safe — Meta deduplicates on the
        // (event_name, event_id) pair, and each name is reported once per side.
        // Sent after the response: the lead is saved, so the visitor shouldn't wait on Meta.
        const dedupe = lead.eventId ? { event_id: lead.eventId } : {};
        after(() => sendFacebookCAPIEvent([
            { event_name: "Schedule", event_time: eventTime, action_source: "website", event_source_url: eventSourceUrl, user_data: userData, ...dedupe },
            { event_name: "Lead",     event_time: eventTime, action_source: "website", event_source_url: eventSourceUrl, user_data: userData, ...dedupe },
        ]));

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Lead route error:", error);
        return NextResponse.json({ success: false, error: "Failed to save lead" }, { status: 500 });
    }
}
