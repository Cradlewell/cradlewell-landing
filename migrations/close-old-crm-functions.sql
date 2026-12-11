-- The old WhatsApp CRM left functions in the database that anyone could call without
-- signing in. Nothing in this app uses them. Signed-in users keep access, because the old
-- app may still be opened. Changes permissions only, no data. Safe to run more than once.
-- Undo: grant execute on function <name> to anon;

revoke execute on function
  public.broadcast_recipient_aggregate_trigger(),
  public.handle_new_user(),
  public.is_account_member(uuid, public.account_role_enum),
  public.notify_conversation_assigned(),
  public.peek_invitation(text),
  public.redeem_invitation(text),
  public.remove_account_member(uuid),
  public.set_member_role(uuid, public.account_role_enum),
  public.touch_presence(text),
  public.transfer_account_ownership(uuid)
from public, anon;
