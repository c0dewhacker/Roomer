-- Records that LDAP sync itself blocked an account, so a later sync can lift
-- that block without also lifting one set by an admin. Accounts already blocked
-- have no recorded origin, so they stay blocked until an admin reactivates them.
ALTER TABLE "User" ADD COLUMN "blockedByLdapSync" BOOLEAN NOT NULL DEFAULT false;
