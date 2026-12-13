-- Run once after deployment and mailbox verification. Do not register a new account.
DO $$
DECLARE
  admin_id text;
BEGIN
  IF EXISTS (SELECT 1 FROM users WHERE lower(email) = 'support@primegold5.com') THEN
    RAISE EXCEPTION 'Destination email already in use';
  END IF;

  UPDATE users
     SET email = 'support@primegold5.com', "tokenVersion" = "tokenVersion" + 1
   WHERE lower(email) = 'support@meta5vip.com' AND role = 'ADMIN'
   RETURNING id INTO STRICT admin_id;

  UPDATE password_reset_tokens SET used = true
   WHERE "userId" = admin_id AND NOT used;
END $$;
