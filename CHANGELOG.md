# Changelog

## [1.5.3](https://github.com/c0dewhacker/Roomer/compare/v1.5.2...v1.5.3) (2026-12-25)


### Bug Fixes

* harden accounts, sign-in, booking history and deployment defaults ([f2ee461](https://github.com/c0dewhacker/Roomer/commit/f2ee461d09e5e48d34d95d73acae1560528f26c7))

## [1.5.2](https://github.com/c0dewhacker/Roomer/compare/v1.5.1...v1.5.2) (2026-12-25)


### Bug Fixes

* **admin:** report conflicts clearly, clear asset tags and hand out import passwords ([a893668](https://github.com/c0dewhacker/Roomer/commit/a89366832d934e514255202fea6e71799445e800))
* **auth:** restore OIDC sign-in ([c1a26fd](https://github.com/c0dewhacker/Roomer/commit/c1a26fd11ebdac97496c0a46dfff53507f21ec4f))
* **auth:** stop one office locking itself out of sign-in ([922c0d3](https://github.com/c0dewhacker/Roomer/commit/922c0d3e21a417cddb54522639736e9f23b2948d))
* **ballots:** skip blocked accounts, respect zone groups and close at local midnight ([28a1de9](https://github.com/c0dewhacker/Roomer/commit/28a1de9e0c85b1688bd71276c33c131fe875a90e))
* **bookings:** apply approval to waitlist claims and reschedules ([d5cacc8](https://github.com/c0dewhacker/Roomer/commit/d5cacc8db221f1ad0e170bc58b05d13099acc696))
* **bookings:** enforce the booking limits that could be bypassed ([d44b0ee](https://github.com/c0dewhacker/Roomer/commit/d44b0eefe7c346c09f30554e483a8bd8a76f3499))
* **bookings:** make Full Day follow the building's working hours ([aea5d0f](https://github.com/c0dewhacker/Roomer/commit/aea5d0fe1a73e4755606f1a3005d197e2f095f54))
* **compose:** default APP_ORIGIN to the port the web app is on ([14a962c](https://github.com/c0dewhacker/Roomer/commit/14a962cdad7b6f2e47363dc9aa1d1d3666eae9bf))
* **compose:** require a database password and generate the admin password ([55a19e5](https://github.com/c0dewhacker/Roomer/commit/55a19e5cccac91bea6cffdcfe1bdd1e654bf25cb))
* correct booking, approval, waitlist and sign-in limit bugs ([d963efb](https://github.com/c0dewhacker/Roomer/commit/d963efbb10fd7f3e1e689831474642f033f4bbe9))
* **deps:** patch vulnerable mysql2 and semver ([70a1c9f](https://github.com/c0dewhacker/Roomer/commit/70a1c9f98350ede502eab124b2accf0211873a8a))
* **deps:** patch vulnerable mysql2 and semver ([a912c13](https://github.com/c0dewhacker/Roomer/commit/a912c131ccf64232e01b6a7adc35d74b2260efd5))
* **floors:** show part-booked desks as bookable for their free hours ([21ae0cf](https://github.com/c0dewhacker/Roomer/commit/21ae0cf4bb42380e317d5bd6163d5eaf7f9f4259))
* **ldap:** apply Use TLS to ldap:// addresses with STARTTLS ([24cdece](https://github.com/c0dewhacker/Roomer/commit/24cdece4406617dfce6030e2861bd4aebc7a3337))
* medium-severity quality findings ([daf3938](https://github.com/c0dewhacker/Roomer/commit/daf3938b7df505491b8ad86bec000adae6cd87d1))
* **provisioning:** page the directory sync and support group renames and PUT ([5fdf4c0](https://github.com/c0dewhacker/Roomer/commit/5fdf4c0e5773586ccae29e0eb2af37d8260d2c60))
* **reports:** count finished bookings weekly and measure the trend in hours ([5c3ebe2](https://github.com/c0dewhacker/Roomer/commit/5c3ebe26816114b3f53765af64d135d7e253e28c))
* restore OIDC sign-in and tighten LDAP and Compose defaults ([4e0d5c0](https://github.com/c0dewhacker/Roomer/commit/4e0d5c08cfd33a991ec28f536ded4296b2e1a495))
* **web:** fit the floor toolbar on every screen and name desks by their name ([b6a70f0](https://github.com/c0dewhacker/Roomer/commit/b6a70f0b9018cb230bb55e4a27f9bf50e26a08b2))

## [1.5.1](https://github.com/c0dewhacker/Roomer/compare/v1.5.0...v1.5.1) (2026-12-12)


### Bug Fixes

* create notification outbox queue before scheduling ([781af21](https://github.com/c0dewhacker/Roomer/commit/781af210bf5a1547ecb6d240f55cc2ef14f90b44))
* **deps:** replace vulnerable workbox glob dependency ([54d9afe](https://github.com/c0dewhacker/Roomer/commit/54d9afe6dfb121a047bcc9a0aef4506c851557da))
* **deps:** replace vulnerable Workbox glob dependency ([6cd8368](https://github.com/c0dewhacker/Roomer/commit/6cd8368ac84b21f0ebe49e82fc0e20c527ef377b))
* **deps:** replace vulnerable Workbox glob dependency ([93e1e2b](https://github.com/c0dewhacker/Roomer/commit/93e1e2b1a0998770f8330888c53606642d041448))
* **queue:** create notification outbox queue before scheduling ([4597e89](https://github.com/c0dewhacker/Roomer/commit/4597e89ac4708ca6e3ebd3c3dc73b1d1c8f59a3f))
* **queue:** create notification outbox queue on startup ([ff21b51](https://github.com/c0dewhacker/Roomer/commit/ff21b51e26a3957facbb3452ed713250d3019427))

## [1.5.0](https://github.com/c0dewhacker/Roomer/compare/v1.4.1...v1.5.0) (2026-12-09)


### Features

* **ballots:** add ordered waitlist and promotion controls ([1a5b8a1](https://github.com/c0dewhacker/Roomer/commit/1a5b8a1a228d4417b582d3cb69ba3c0fcec1761e))
* **ballots:** configurable allocation, offers, and waitlist lifecycle ([ade05ac](https://github.com/c0dewhacker/Roomer/commit/ade05aca0f93e979b7e0997de0950e5a206e2754))
* **ballots:** configurable ballot engine and waitlist lifecycle ([dc5cdfb](https://github.com/c0dewhacker/Roomer/commit/dc5cdfbd1cd06ce8d32d25f688384d781b87b4af))


### Bug Fixes

* **api:** use named web-push exports for v4 ([b343644](https://github.com/c0dewhacker/Roomer/commit/b343644480cd03c0039c0a7d9635ea9efc5a594c))
* remediate ballot and platform audit findings ([392b84c](https://github.com/c0dewhacker/Roomer/commit/392b84c0552eba86423d7a52e2601a97fbea7bb3))
* remediate ballot and platform audit findings ([0c206eb](https://github.com/c0dewhacker/Roomer/commit/0c206ebe3584570dccb699d91b65540a3b40e03e))

## [1.4.1](https://github.com/c0dewhacker/Roomer/compare/v1.4.0...v1.4.1) (2026-11-06)


### Bug Fixes

* **deps:** raise fast-uri override to ^3.1.9 ([66b93a6](https://github.com/c0dewhacker/Roomer/commit/66b93a6f57cc97ed6f4d930aa54ba56ce931b2c6))


### Dependencies

* bump 21 dependencies, including nodemailer 10.2.1 (fixes two address-parser advisories), @aws-sdk/client-s3, the Fastify plugins, vite and @hookform/resolvers 6 ([#400](https://github.com/c0dewhacker/Roomer/issues/400))

## [1.4.0](https://github.com/c0dewhacker/Roomer/compare/v1.3.0...v1.4.0) (2026-10-17)


### Features

* **chart:** S3 credentials from an existing Secret, with validation ([#395](https://github.com/c0dewhacker/Roomer/issues/395)) ([08f5405](https://github.com/c0dewhacker/Roomer/commit/08f540599b07cada2a5c0d85da5be2dea99a705c))
* S3-compatible file storage ([#393](https://github.com/c0dewhacker/Roomer/issues/393)) ([7a6a0b3](https://github.com/c0dewhacker/Roomer/commit/7a6a0b3bc8245261154d3d0ed2d050748458a6d3))


### Bug Fixes

* **api:** convert DXF floor plans to SVG again ([#392](https://github.com/c0dewhacker/Roomer/issues/392)) ([160d554](https://github.com/c0dewhacker/Roomer/commit/160d554c126d58847ed893316d75718b348f2c9a))
* **web:** bundle the Inter font files instead of 404ing them ([#390](https://github.com/c0dewhacker/Roomer/issues/390)) ([3ed03b5](https://github.com/c0dewhacker/Roomer/commit/3ed03b59c2a13e43fd1be50a9863ddb7c2702fc4))

## [1.3.0](https://github.com/c0dewhacker/Roomer/compare/v1.2.1...v1.3.0) (2026-10-16)


### Features

* **chart:** bundled PostgreSQL on official postgres:18 with automatic migration from Bitnami ([#385](https://github.com/c0dewhacker/Roomer/issues/385)) ([2f19ddc](https://github.com/c0dewhacker/Roomer/commit/2f19ddc5962a6df82268e4d0b8a0231b4752aa4f))


### Bug Fixes

* **deps:** dependency updates (supersedes [#384](https://github.com/c0dewhacker/Roomer/issues/384)) ([#387](https://github.com/c0dewhacker/Roomer/issues/387)) ([75def46](https://github.com/c0dewhacker/Roomer/commit/75def46120ba5dc56e065d340cc57c47b43d2034))
* **seed:** stop the demo seed crash-looping the API on restart ([#386](https://github.com/c0dewhacker/Roomer/issues/386)) ([9b286f9](https://github.com/c0dewhacker/Roomer/commit/9b286f96f40e1e854858d49f418d841886f8cfea))

## [1.2.1](https://github.com/c0dewhacker/Roomer/compare/v1.2.0...v1.2.1) (2026-10-03)


### Bug Fixes

* **deps:** dependency updates + security fixes (supersedes [#377](https://github.com/c0dewhacker/Roomer/issues/377)–[#380](https://github.com/c0dewhacker/Roomer/issues/380)) ([#381](https://github.com/c0dewhacker/Roomer/issues/381)) ([32a6770](https://github.com/c0dewhacker/Roomer/commit/32a67706db4908dc145a6b0c54045033a20108b1))

## [1.2.0](https://github.com/c0dewhacker/Roomer/compare/v1.1.1...v1.2.0) (2026-09-09)


### Features

* **web:** give the UI a real type system, a shared page frame, and accent-aware charts ([1ac5dfd](https://github.com/c0dewhacker/Roomer/commit/1ac5dfdda2892282e5b5f820964809ce7eb9b440))
* **web:** type system, accent-aware charts, and two rendering fixes ([ce07118](https://github.com/c0dewhacker/Roomer/commit/ce0711823d81f8d66933d7bfdce2d2db2d1820a8))


### Bug Fixes

* **web:** always show the category in the asset label, including when it repeats the name ([4db743a](https://github.com/c0dewhacker/Roomer/commit/4db743a818554e969dd35531e38fab4fcb3fdc91))
* **web:** make the bookings empty state align with the page and offer the next step ([164087f](https://github.com/c0dewhacker/Roomer/commit/164087fed68e1c3afa8588ae5b276e614f3dd7c3))
* **web:** name the asset's category in the "you usually book" suggestion ([6d17d1c](https://github.com/c0dewhacker/Roomer/commit/6d17d1ce13f995c28c17d514f8f4fac3013efb00))
* **web:** name the asset's category in the "you usually book" suggestion ([256144d](https://github.com/c0dewhacker/Roomer/commit/256144dd196f302c6f3a724fd31d2ebdb848764b))


### Reverts

* **web:** drop PageShell, keep the type system and chart changes ([cfaa88a](https://github.com/c0dewhacker/Roomer/commit/cfaa88afde65dbe19abbc3b4bbb782ef269a9505))

## [1.1.1](https://github.com/c0dewhacker/Roomer/compare/v1.1.0...v1.1.1) (2026-09-09)


### Bug Fixes

* bump sharp to 0.35.4 and nodemailer to 9.1.1, clearing 5 open security alerts ([b4e3fb0](https://github.com/c0dewhacker/Roomer/commit/b4e3fb06b9895ca9be5173a240054cf540224c38))
* harden runtime dependencies and reduce API image size ([bfee684](https://github.com/c0dewhacker/Roomer/commit/bfee68489fe70e8582fe7b52970548663ec828e8))
* stop shipping /app twice, cutting the API image from 963MB to 561MB ([ef21484](https://github.com/c0dewhacker/Roomer/commit/ef21484227c7c15b0149d96955d7be210ff66805))

## [1.1.0](https://github.com/c0dewhacker/Roomer/compare/v1.0.1...v1.1.0) (2026-09-08)


### ⚠ BREAKING CHANGES

* TRUST_PROXY=true is no longer accepted and the API will not start with it. Set it to the peers you actually trust to send X-Forwarded-For — behind the bundled nginx (Docker Compose or the Helm chart) that is `loopback,uniquelocal`. The shipped compose files and Helm chart are already updated, so only hand-written .env files or custom manifests need changing. `true` trusted the entire X-Forwarded-For chain, which made request.ip the left-most entry — a value supplied by the client — letting any caller forge their own IP, get a fresh rate-limit bucket per request, and falsify the IP recorded on every audit-log row. Numeric hop counts are rejected too, since fastify 5.12.1 removed hop-count trust and a number now means "trust nothing". See "Upgrading to 1.1.0" in the README.

### Features

* make systemic push-delivery failure observable via counter and structured logs ([b20ccff](https://github.com/c0dewhacker/Roomer/commit/b20ccff484dbc74655a6244467ca516f552a97b6))


### Bug Fixes

* empty-scope ballot was manageable by any authenticated user, and reachable via PATCH ([e44a3dc](https://github.com/c0dewhacker/Roomer/commit/e44a3dc3d626f5f031aec3bb90fdf525d5aefff4))
* harden security and refactor application structure ([3ea8460](https://github.com/c0dewhacker/Roomer/commit/3ea846025ef513bf466ae3c3ada33f3864217d36))
* install pnpm via npm instead of corepack, unblocking the Node 26 base-image bump ([317e67f](https://github.com/c0dewhacker/Roomer/commit/317e67fe778208206a8eea36712a0585d61932ad))
* require guestEmail whenever guestName is set, closing the guest-booking quota bypass ([d0d1bfd](https://github.com/c0dewhacker/Roomer/commit/d0d1bfde90ff8ecb2bcfadabe893f09160583559))
* state that Utilisation Trend measures every month against today's desk count ([c1024b6](https://github.com/c0dewhacker/Roomer/commit/c1024b6ae060eff6444a4d6a9c709d0d3476623a))
* upgrade fastify, xmldom, fast-uri and pin browserslist/mysql2 to clear 11 advisories ([df80829](https://github.com/c0dewhacker/Roomer/commit/df80829c0d41f8ea86f2c4e5d012000372bc8e19))
* X-Forwarded-For spoofing let any client forge request.ip, bypassing every rate limit ([79742dc](https://github.com/c0dewhacker/Roomer/commit/79742dc155cee9bf42b4dd07123d8c8ccca4480b))


### Documentation

* add 1.1.0 upgrade note for the TRUST_PROXY change ([416a0a1](https://github.com/c0dewhacker/Roomer/commit/416a0a13fd8aafdfb4b665dac1d4e41ba6690261))

## [1.0.1](https://github.com/c0dewhacker/Roomer/compare/v1.0.0...v1.0.1) (2026-08-27)


### Bug Fixes

* "Book it" on a suggested desk silently did nothing for zone-less assets ([ef09584](https://github.com/c0dewhacker/Roomer/commit/ef09584fcc89f2d663186fa8074cbad683f5a43e))
* /admin/manager-requests route guard admitted floor managers the backend never authorizes ([831c09f](https://github.com/c0dewhacker/Roomer/commit/831c09fb3abf1784b4be1bbd028f60c8794f311e))
* a whitespace-only department name silently created/renamed to a blank name ([ab473a3](https://github.com/c0dewhacker/Roomer/commit/ab473a3f7c243212da47918d04bfb1a62618ecad))
* Access Summary dialog showed stale manager/access-group data after a revoke ([93b21be](https://github.com/c0dewhacker/Roomer/commit/93b21bed7e0dcb98492e3d0cacacdb0b24668dbd))
* admin user creation/bulk-import could create duplicate accounts differing only by email casing ([67eb157](https://github.com/c0dewhacker/Roomer/commit/67eb157fea4c9c38d6867e04cd438b8e22269749))
* advance-booking-window cap was invisible to non-admins and drifted by a day ([0deb983](https://github.com/c0dewhacker/Roomer/commit/0deb983f1ff0b73eab0986ff611bf6e03d47ab03))
* analytics reports silently misattributed bookings near a building's local midnight to the wrong UTC calendar day ([3e5469e](https://github.com/c0dewhacker/Roomer/commit/3e5469ecb774e395ab58da721118a1a2a465ec77))
* approve/reject could double-promote the queue and confirm elapsed bookings ([b8c610c](https://github.com/c0dewhacker/Roomer/commit/b8c610c87fa69fcec12129b2d6aab60ea2f500ae))
* ballot decline/draw/withdraw and queue claim/cancel had the same unguarded-write race ([50be363](https://github.com/c0dewhacker/Roomer/commit/50be3639cdc145ee013b5fb206d6ae56a6859edc))
* ballot registration-close check used strict &lt; while the draw-eligibility sweep used inclusive &lt;= ([e3a7242](https://github.com/c0dewhacker/Roomer/commit/e3a72424564392cb31d6c94af8b6e94b5eed7817))
* ballots UI had a stale Enter button, wrong-day slot dates, and no live refresh ([641f3dd](https://github.com/c0dewhacker/Roomer/commit/641f3ddb86e8be28a0f10d4b2ad1e302ebef2643))
* booking approvals list didn't self-heal after a stale action, no live refresh, no elapsed gate ([68332f7](https://github.com/c0dewhacker/Roomer/commit/68332f7b25416683f7ea207d532244ad2e96f0da))
* booking reschedule dialog edited times in the browser's timezone, not the booking's ([feb3ce0](https://github.com/c0dewhacker/Roomer/commit/feb3ce0b674a20f153b0e75dd2df6459ef9e1f7c))
* bookings list split past/upcoming on a single global UTC cutoff ([31959d0](https://github.com/c0dewhacker/Roomer/commit/31959d0c286642efc8c2ad15440b968a74a9e892))
* Bookings Report showed every booking's time in the wrong timezone ([39051c0](https://github.com/c0dewhacker/Roomer/commit/39051c0db3e4770b22850ac12f2d301a1d69ccfe))
* building admins and floor managers silently 403'd on their own admin pages ([ed0a9d5](https://github.com/c0dewhacker/Roomer/commit/ed0a9d583d06af2fc575aada836c0e978a1fcbc5))
* building admins could never save their own building's settings ([4250a45](https://github.com/c0dewhacker/Roomer/commit/4250a45eaea2a9f4b05df30c254d92533e9ef5bc))
* bulk CSV import (buildings/floors/zones/assets) had no audit log entry ([1adf4bf](https://github.com/c0dewhacker/Roomer/commit/1adf4bf7466ff5894fcf0d3b248cb1dabb564420))
* bulk imports created duplicate buildings/floors/zones/categories differing only by name casing ([422dda4](https://github.com/c0dewhacker/Roomer/commit/422dda473d83c9637b84e2dde15cbe712feee521))
* cancelling a floor edit left the discarded values in the form for next time ([dfaf94c](https://github.com/c0dewhacker/Roomer/commit/dfaf94c61a6b688f2aec433f1869da1f548da9d4))
* cancelling a lease edit left the discarded values in the form for next time ([b708db2](https://github.com/c0dewhacker/Roomer/commit/b708db262aa6e7ee527b2fc37a9d389300fd66ef))
* cancelling/rescheduling a booking left the floor plan showing stale availability; cancel button wasn't guarded against a double-click ([7f4263f](https://github.com/c0dewhacker/Roomer/commit/7f4263f7281a118e40ea383c6e091a35b282add6))
* capacity-planning average daily attendance excluded zero-booking days ([7e6afc0](https://github.com/c0dewhacker/Roomer/commit/7e6afc0c289e30aab2ad6054ba46cdd9947dabf2))
* category icon delete/upload had the same delete-vs-upload TOCTOU race as floor-plans/lease-documents ([4376725](https://github.com/c0dewhacker/Roomer/commit/4376725187ed9ede6bda0087b6d9d857f51981c7))
* clicking most notification types silently did nothing ([ca0c2c5](https://github.com/c0dewhacker/Roomer/commit/ca0c2c5058b2f34e19fc3eddb97c86965e78f700))
* concurrent check-in requests could double-fire the webhook and audit log ([eaf9f49](https://github.com/c0dewhacker/Roomer/commit/eaf9f49c1d9eacb60550be75ab8bf582d524429a))
* concurrent CSV imports sharing a new asset_tag could crash and roll back an entire valid batch ([a8c653e](https://github.com/c0dewhacker/Roomer/commit/a8c653eeaaab66d7fd7e99d5726be41b3f331015))
* cost-per-seat analytics missed the timezone fix applied to every other analytics endpoint today ([58b1a53](https://github.com/c0dewhacker/Roomer/commit/58b1a535295e470d88e95bd182f09e8e4c4f78d0))
* deleting a floor/lease/building could orphan a file uploaded in the same instant ([dc21b8b](https://github.com/c0dewhacker/Roomer/commit/dc21b8b76609e66b259864f85a7655179edfdf0c))
* deleting an asset cascade-deleted queue entries with no cleanup, unlike bookings ([5ef182b](https://github.com/c0dewhacker/Roomer/commit/5ef182b56754641ef27418d4477ffae4fa71ea7f))
* desk suggestions endpoint applied one naive UTC day across candidates in different buildings ([0cfe555](https://github.com/c0dewhacker/Roomer/commit/0cfe555fe4b8ce510ce7c2391a5a4f26e9939959))
* five more incomplete cache-invalidation gaps (transfers/swaps, recurring bookings, bulk import, categories) ([117d729](https://github.com/c0dewhacker/Roomer/commit/117d7299b740784a92cb9454bbad43d5eac5eb8c))
* floor availability endpoint used a naive UTC day instead of the building's local day ([93288c4](https://github.com/c0dewhacker/Roomer/commit/93288c4c04f99eb692611d7e96084e2c430498cb))
* FLOOR_AVAILABLE notifications kept notifying subscribers who'd lost access to the floor ([426b771](https://github.com/c0dewhacker/Roomer/commit/426b77132f7671c99fba9747a580b701e930dad0))
* FLOOR_AVAILABLE notifications showed the wrong calendar day for buildings off UTC ([04da4b7](https://github.com/c0dewhacker/Roomer/commit/04da4b7a2999f12fb6b094ca2c67ebe30d563c43))
* LDAP login/sync could silently re-link a recycled email to a different identity ([db0833c](https://github.com/c0dewhacker/Roomer/commit/db0833c8dd9d5776d9cc2940b443eaace33d6364))
* make-desk-available dialog constructed times in the browser's timezone, not the desk's ([09d0138](https://github.com/c0dewhacker/Roomer/commit/09d0138aab22b7e12bea5f1efd246cc45db3644d))
* manager-requests admin page had the same stale-list/wrong-timezone gaps as booking-approvals ([c68fb28](https://github.com/c0dewhacker/Roomer/commit/c68fb28ddead9a3a7298e83a1381a75450d9d85d))
* max-advance-booking-days cutoff was a rolling instant, not a calendar-day boundary ([f110a01](https://github.com/c0dewhacker/Roomer/commit/f110a01c5f563d2a40cb078a9cfac430b6ffb453))
* no-show release cron could clobber a check-in that landed in its own race window ([630e3ab](https://github.com/c0dewhacker/Roomer/commit/630e3ab42981f86b7e9555f1318b7c7ee7ee9fa0))
* offset pagination had no tiebreaker on non-unique sort columns ([867582c](https://github.com/c0dewhacker/Roomer/commit/867582c3ef708fdc1e6913b0a739d6e2bb7c481f))
* OIDC/SAML/LDAP department and manager attribute mappings could never be cleared once set ([6a55c91](https://github.com/c0dewhacker/Roomer/commit/6a55c91a903e228459167c4d29c2d2d286d858e5))
* one-off desk bookings were constructed in the browser's timezone, not the building's ([91c7a1a](https://github.com/c0dewhacker/Roomer/commit/91c7a1ace4eac5ee19d3aba21428b7f20a7f6264))
* push notification preferences page missing a toggle for booking-approval requests ([d8b2644](https://github.com/c0dewhacker/Roomer/commit/d8b2644744a4900ecaa53aded5222ef8b2d84cc2))
* queue and transfer/swap notification emails rendered every time in UTC, not the booking's building timezone ([62131c8](https://github.com/c0dewhacker/Roomer/commit/62131c846c711b5793bd46ca495269b9a889d865))
* queue claim deadlines rendered in the wrong timezone with no client-side expiry gate ([050b961](https://github.com/c0dewhacker/Roomer/commit/050b961d89c28be46d273e7b22cae0696ffbc700))
* recurring-booking form had no upper bound on "repeat until", and no indication a booking was part of a series ([d3ba98d](https://github.com/c0dewhacker/Roomer/commit/d3ba98dcc8f4017fc4e6de97bd7a8baed4d165d1))
* recurring-series PATCH had three correctness bugs in extend/shorten ([f80cde9](https://github.com/c0dewhacker/Roomer/commit/f80cde9f4c69c74b4bf70a8416ddc44fe1e683b5))
* saving any org setting 400'd because 'UTC' failed its own timezone validation; timezone dropdown was slow and glitchy ([60773ac](https://github.com/c0dewhacker/Roomer/commit/60773acb6acd59dd264a49825fc6b2096f7cbbad))
* SCIM group-name advisory lock reused an already-taken classid ([f53dafb](https://github.com/c0dewhacker/Roomer/commit/f53dafb42a101de7ecc887941fd49fbdc564c4bf))
* SCIM had a privilege-escalation gap, a filter bug, wrong replace semantics, and no externalId uniqueness ([25a5147](https://github.com/c0dewhacker/Roomer/commit/25a51475850b4c4fbf6cc87da1de7ccae404c4d2))
* **security:** admin password reset silently created a local-login backdoor on SSO-federated accounts ([2c81323](https://github.com/c0dewhacker/Roomer/commit/2c813231b104555eccc2607234ed8294468312f8))
* **security:** HTML injection into transactional email &lt;title&gt; via unescaped display names ([31a8f0b](https://github.com/c0dewhacker/Roomer/commit/31a8f0b9f5714151e3ace381bd8a765d02f324b3))
* **security:** resource-role grants could be duplicated by a race, and revoking one duplicate silently left admin access in place ([2cdfa34](https://github.com/c0dewhacker/Roomer/commit/2cdfa340be5272be6ba27407bf941f838b9b9bda))
* **security:** SCIM could hijack a privileged user's identity, enabling full SUPER_ADMIN takeover via SSO ([7b0b5fd](https://github.com/c0dewhacker/Roomer/commit/7b0b5fd2e1610b9d9d85659f9a96d655592bfa42))
* self-download .ics violated RFC 5546, swap-accept double-bumped SEQUENCE, guest invites linked to a page guests can't load ([6dc2aa4](https://github.com/c0dewhacker/Roomer/commit/6dc2aa43f12030052ca27347c93d721b5f6ea00e))
* service worker precached ~1.7MB of admin/edge-case code for every visitor ([7ee7391](https://github.com/c0dewhacker/Roomer/commit/7ee7391bb4e9a4081715bf2251a53359ee17c55e))
* six more instances of the missing-sibling-query-invalidation bug across the frontend ([ad04aaa](https://github.com/c0dewhacker/Roomer/commit/ad04aaafb31ecc0f13039614899b8f8c576b865d))
* surface a declined booking's rejection note to the requester ([46119c8](https://github.com/c0dewhacker/Roomer/commit/46119c8bb87d0206a20115984fb3af800d37e871))
* switching floors mid-edit could silently corrupt the PREVIOUS floor's layout ([bf7fc6d](https://github.com/c0dewhacker/Roomer/commit/bf7fc6d62d14b388cff88e97197047879ed35e0f))
* three admin pages left-justified instead of centered; building/floor override cards stuck in a narrow fixed-width column ([3c22ec8](https://github.com/c0dewhacker/Roomer/commit/3c22ec8544df42710136219087d2825343c5a8fd))
* three more incomplete cache-invalidation gaps in the admin UI ([439854c](https://github.com/c0dewhacker/Roomer/commit/439854cd2b4d150e3f7b8bced007df9a3b1e09ed))
* transfer/swap accept could reassign a booking cancelled underneath it ([65344b2](https://github.com/c0dewhacker/Roomer/commit/65344b2eaf49a49ba07ddc0fa7dd80fc58b2c2b2))
* transfer/swap accept/decline/withdraw could silently clobber each other ([564b1b1](https://github.com/c0dewhacker/Roomer/commit/564b1b103f38ff7833a84c509762c3d7c97a4cf0))
* transfer/swap requests rendered in the wrong timezone, could go stale for up to 15 minutes, never live-refreshed ([0841b0e](https://github.com/c0dewhacker/Roomer/commit/0841b0e72fc1d6fc34754093623fd53d5e6b0e70))
* transfer/swap webhooks never got enriched — wrong id used for the lookup ([6c28c79](https://github.com/c0dewhacker/Roomer/commit/6c28c79df82ff668e81e950dafd61d37a170cb46))
* two booking-mutation correctness bugs — double-cancel race double-promotes the queue; reschedule bypassed the actual occupant's limits when done on their behalf ([36da8d8](https://github.com/c0dewhacker/Roomer/commit/36da8d88d2f5dc70910dc0f3170e17af3ee41b29))
* two endpoints leaked restricted-floor desk data with no group-access check ([be73cfd](https://github.com/c0dewhacker/Roomer/commit/be73cfda5f453a07afebc29766acb217a775a178))
* two lint-breaking regressions from this session's own earlier fixes (conditional hooks, impure Date.now in render) ([ac1f8f8](https://github.com/c0dewhacker/Roomer/commit/ac1f8f8387383cc70d07076ebdd4a15f6a04068b))
* two stale-state bugs in DeskPanel — unreset queue expiry, missing assignment-cache invalidation ([f8e38e3](https://github.com/c0dewhacker/Roomer/commit/f8e38e3d94a3dc9688a7b6da7d8def19bceeb252))
* UserGroup.name had no case-insensitive dedup, unlike every other named entity ([4cc98b4](https://github.com/c0dewhacker/Roomer/commit/4cc98b42c76219e49dd77678b485635ce1ec67ca))
* utilisation reports could show over 100%, desk-days used a hardcoded 8-hour day, and unassigned users vanished from department rollups ([cf62f85](https://github.com/c0dewhacker/Roomer/commit/cf62f85481cfbae6bb09f661aa225300f0e314bd))
* webhook delivery log had no live refresh, couldn't tell retrying from exhausted, shared a ping mutation across every row ([a85d1c4](https://github.com/c0dewhacker/Roomer/commit/a85d1c4bdb323246d8d078a0b0da4903550e9fda))
* webhook retries kept posting to an endpoint's old URL after it was edited ([67ff6a1](https://github.com/c0dewhacker/Roomer/commit/67ff6a1d8fd442885e60d63b3cf53abab9662dd8))
* whitespace-only names accepted across every entity type, not just departments ([dd68ec3](https://github.com/c0dewhacker/Roomer/commit/dd68ec3a6bdc71aaf1284be7b91e626e0480f6f9))
* zonedWallClockToUtc depended on the server process's own system timezone, not just the target building's ([7e110d6](https://github.com/c0dewhacker/Roomer/commit/7e110d6eb6ce4bf41aab818702a25ccc83d3ea19))


### Performance Improvements

* floor plan panning re-rendered every desk marker on every raw pointer-move tick ([1e4a073](https://github.com/c0dewhacker/Roomer/commit/1e4a07363976b21f58ecfdd6215ed84a0c75f8e8))

## [1.0.0](https://github.com/c0dewhacker/Roomer/compare/v0.5.3...v1.0.0) (2026-08-25)


### Features

* audit-log instrumentation Batch A — identity & permissions ([#234](https://github.com/c0dewhacker/Roomer/issues/234)) ([848b914](https://github.com/c0dewhacker/Roomer/commit/848b91450ee0065c8437e0ece49e0386607b79c4))
* audit-log instrumentation Batch B — workplace hierarchy & inventory ([#234](https://github.com/c0dewhacker/Roomer/issues/234)) ([931cf25](https://github.com/c0dewhacker/Roomer/commit/931cf25a81d92d71066283afc9606b4f8137c265))
* audit-log instrumentation Batch C — bookings & scheduling ([#234](https://github.com/c0dewhacker/Roomer/issues/234)) ([ae43183](https://github.com/c0dewhacker/Roomer/commit/ae43183dd9bb441359a5cd84b1ae6d4e8388c04b))
* audit-log instrumentation Batch D — settings, org, and auth JIT ([#234](https://github.com/c0dewhacker/Roomer/issues/234)) ([673ce36](https://github.com/c0dewhacker/Roomer/commit/673ce36488fed7b341795af2a656d3e3ea1e770f))
* audit-logging core infrastructure — schema, API, admin UI ([#234](https://github.com/c0dewhacker/Roomer/issues/234)) ([6977b71](https://github.com/c0dewhacker/Roomer/commit/6977b7182b8bf6b7ee016f8968c23aee35d37f29))
* **audit:** instrument webhooks/push/notifications (Batch E, final) ([04ce00b](https://github.com/c0dewhacker/Roomer/commit/04ce00b713f037325e7c4d8e66ec048d5811dead))
* **ballot:** weighted priority for repeat losers; all-buildings scope option ([8a5dc72](https://github.com/c0dewhacker/Roomer/commit/8a5dc7286cd7ba1b048e0007597946c05c3127d5))
* booking approval workflows ([#74](https://github.com/c0dewhacker/Roomer/issues/74)) ([01d7fdb](https://github.com/c0dewhacker/Roomer/commit/01d7fdb8aa9b8238f2723b7e7d9f7847056de676))
* booking ballot system ([#159](https://github.com/c0dewhacker/Roomer/issues/159)) ([d9adc6b](https://github.com/c0dewhacker/Roomer/commit/d9adc6beaa2879aac4699dde099683d5bb231f22))
* capacity planning, utilisation trend, and cost-per-seat analytics ([#84](https://github.com/c0dewhacker/Roomer/issues/84) partial) ([594bd8f](https://github.com/c0dewhacker/Roomer/commit/594bd8fa953cd79b65864a82f3dcc1e20c4ed6f8))
* CSV export for the raw bookings report ([#78](https://github.com/c0dewhacker/Roomer/issues/78) part 1/3) ([14328a1](https://github.com/c0dewhacker/Roomer/commit/14328a1abef97a7d4ac873b02b693f512098298d))
* CSV via Accept: text/csv on the list-shaped analytics endpoints ([#78](https://github.com/c0dewhacker/Roomer/issues/78) part 2/3) ([0176965](https://github.com/c0dewhacker/Roomer/commit/01769659471b5f96606f150212eab528da9a5cba))
* desk swap and booking transfer ([#83](https://github.com/c0dewhacker/Roomer/issues/83)) ([3a24b9d](https://github.com/c0dewhacker/Roomer/commit/3a24b9d0ac35b4196efc8f7407865995360bcc51))
* extend/shorten recurring booking series end date, preview all occurrences ([ba4fd75](https://github.com/c0dewhacker/Roomer/commit/ba4fd75799cffb52939041a4da1461b305c7c8fd))
* lease expiry notifications + webhook events ([#222](https://github.com/c0dewhacker/Roomer/issues/222)) ([a1453c7](https://github.com/c0dewhacker/Roomer/commit/a1453c7828f56803d36b925b002eef6c88962e5e))
* meeting room / shared space bookings with capacity ([#68](https://github.com/c0dewhacker/Roomer/issues/68)) ([01baea0](https://github.com/c0dewhacker/Roomer/commit/01baea06b44d3ba7ae586abe2c8ed1953b67ba63))
* multi-timezone and working-hours support ([#72](https://github.com/c0dewhacker/Roomer/issues/72)) ([a4465be](https://github.com/c0dewhacker/Roomer/commit/a4465beaeb4b4f1e23de9f67fd4f0f61be95d4e5))
* PWA installability — manifest, service worker, app-shell caching ([#76](https://github.com/c0dewhacker/Roomer/issues/76) phase 1) ([8b6a9e1](https://github.com/c0dewhacker/Roomer/commit/8b6a9e106b1299c36e73d216ff6c530ae5157128))
* QR-on-desk scan-to-book/check-in ([#76](https://github.com/c0dewhacker/Roomer/issues/76) phase 3) ([bf8499f](https://github.com/c0dewhacker/Roomer/commit/bf8499f0d82527581867f2acc585eb6e29a9811a))
* self-service floor manager access requests ([#85](https://github.com/c0dewhacker/Roomer/issues/85)) ([646b1e3](https://github.com/c0dewhacker/Roomer/commit/646b1e3eff440de1238e9b6ff1701ae37179a26e))
* smart desk suggestions in the booking flow ([#90](https://github.com/c0dewhacker/Roomer/issues/90)) ([682a694](https://github.com/c0dewhacker/Roomer/commit/682a694fbd1a0b716b7eaa79463d878f9099b5cc))
* visitor/guest booking ([#79](https://github.com/c0dewhacker/Roomer/issues/79)) ([2fa335a](https://github.com/c0dewhacker/Roomer/commit/2fa335acb3227caedbfeb143bde5fafe5a53d9fa))
* Web Push notifications ([#76](https://github.com/c0dewhacker/Roomer/issues/76) phase 2) ([57e2359](https://github.com/c0dewhacker/Roomer/commit/57e23592335d5f46d4d9ebf18d012b0199f68503))
* weekly utilisation summary email for Super Admins ([#78](https://github.com/c0dewhacker/Roomer/issues/78) part 3/3) ([db965c9](https://github.com/c0dewhacker/Roomer/commit/db965c954626ccd928d83747d686d386741dabad))
* wire AssetZone secondary zone memberships into floor-plan/availability ([#224](https://github.com/c0dewhacker/Roomer/issues/224)) ([ca90912](https://github.com/c0dewhacker/Roomer/commit/ca90912542457d86aeba2df3c70a9fdb5f2fa868))
* Zone Groups admin UI ([#224](https://github.com/c0dewhacker/Roomer/issues/224)) ([f3a4c8f](https://github.com/c0dewhacker/Roomer/commit/f3a4c8fcfb8ca3e95ad8e2141ad505134f75dff7))


### Bug Fixes

* 12 of 24 notification types had no opt-out toggle in the UI ([8961c5b](https://github.com/c0dewhacker/Roomer/commit/8961c5b88386efdc5d45295effcffe11ec8aa352))
* **analytics:** every report endpoint undercounted historical bookings toward zero ([1a53f5a](https://github.com/c0dewhacker/Roomer/commit/1a53f5ae5cf20ad81d222d36e158668526fd5cb4))
* **assets-admin:** Delete hidden from floor managers the backend actually permits; capacity/colour validation gaps ([59e2a57](https://github.com/c0dewhacker/Roomer/commit/59e2a571afaa02ad24db4447cbb7d694074f7408))
* **assets:** desk suggestions ignored PENDING_APPROVAL, could recommend an unbookable desk ([7039169](https://github.com/c0dewhacker/Roomer/commit/7039169108eebfb8965d49c62cf9d31b5184539c))
* **assets:** user-assignments export had no row cap, unlike every other export path ([3107d4c](https://github.com/c0dewhacker/Roomer/commit/3107d4c8af653c09b8b1da6717a8e82b3a434a11))
* **auth:** interactive LDAP login never revoked a role after IdP group removal ([9937b9b](https://github.com/c0dewhacker/Roomer/commit/9937b9ba76ba9d0393280b22b092d4b0378da8ed))
* ballot admin "Open run" button silently no-op'd while reporting success ([0df84f7](https://github.com/c0dewhacker/Roomer/commit/0df84f7a935ff0d91b8be176a30276646fc6e6e2))
* **ballot:** shared asset cursor under-allocated the draw; run-creation had a duplicate-run race ([b68458a](https://github.com/c0dewhacker/Roomer/commit/b68458ac0df4bfd9d1a57423937df2eced91d83c))
* **bookings:** approve/reject raced unconditional updates, could double-book a desk ([a2b02ce](https://github.com/c0dewhacker/Roomer/commit/a2b02ceae078598b8c303ea5a2f0ddef2b402857))
* **bookings:** recurring rule times shown in wrong timezone; approvals page showed no time-of-day ([814ac60](https://github.com/c0dewhacker/Roomer/commit/814ac60981e09414f9cadeb5a6a9c2345b2ff0a0))
* **bookings:** swap accept never re-validated the same-time invariant ([8d3c83e](https://github.com/c0dewhacker/Roomer/commit/8d3c83ea5eac068bfc0f651c761f6ff62f61f0a1))
* bulk booking-cancel path never notified the original booker ([8f55fd3](https://github.com/c0dewhacker/Roomer/commit/8f55fd3dbdcb5180d7bdfbfc620f55b609f7feab)), closes [#228](https://github.com/c0dewhacker/Roomer/issues/228)
* claim-expiry cron could overwrite a just-claimed queue entry back to EXPIRED ([dd9b487](https://github.com/c0dewhacker/Roomer/commit/dd9b487c4e915966536b970ba80ca7e4f4178d29))
* CSV exports missing UTF-8 BOM cause mojibake in Excel ([62fff97](https://github.com/c0dewhacker/Roomer/commit/62fff97c0751b1f44d04c2219814539885cf5545))
* **departments,manager:** manager-hierarchy cycles could be created; department names fragmented on case/whitespace ([afbc706](https://github.com/c0dewhacker/Roomer/commit/afbc7064179079799dccf9b5f13123c0f7c1d860))
* **directory:** "who's in" used a fixed UTC day window, dropping/misfiling bookings near midnight in non-UTC buildings ([669f8be](https://github.com/c0dewhacker/Roomer/commit/669f8bec738153767d27d1ab5628bdef4f80b47d))
* eight colleague-picker search boxes silently 403'd for anyone who isn't SUPER_ADMIN ([927c9f7](https://github.com/c0dewhacker/Roomer/commit/927c9f742c68401f6435d4dedf8e0a23773250fc))
* email notification times rendered in the API server's ambient OS timezone ([00ae730](https://github.com/c0dewhacker/Roomer/commit/00ae7304c97ea06c3b7b831e8bf700074fcbe82e))
* every rate-limited request across the whole API returned 500 instead of 429 ([f99b761](https://github.com/c0dewhacker/Roomer/commit/f99b761bda091724befcdbf7b36c8ab9288a42f7))
* every real webhook delivery to an external endpoint failed with a bare "fetch failed" ([8846ddd](https://github.com/c0dewhacker/Roomer/commit/8846dddad3552282d6a5c60191d3989896f39665))
* extending a recurring booking series never fired a notification or webhook ([3a9995a](https://github.com/c0dewhacker/Roomer/commit/3a9995abfb4017096b0a7a4a7d428d635267825e))
* extending a recurring series bypassed the approval workflow entirely ([8e68f70](https://github.com/c0dewhacker/Roomer/commit/8e68f70f68ef4a17e4b8bb6870ff8a85cdd02140))
* floor manager could relocate assets onto floors they don't manage ([af45271](https://github.com/c0dewhacker/Roomer/commit/af45271f654901e6a10e27791c69b1bbd05b2469))
* floor/building/zone-delete and blocked-user cancellations never fired the booking.cancelled webhook ([1336f5a](https://github.com/c0dewhacker/Roomer/commit/1336f5ad7b3667c03c5e1e65505adde4ac2aac3f))
* fully-deprovisioned IdP admin never lost SUPER_ADMIN or group access ([1b7249d](https://github.com/c0dewhacker/Roomer/commit/1b7249d833fa0f11bd1dabc1911c89c0f7d8bb19))
* **groups:** add-relation races misreported an FK violation as "already exists" ([ec441c5](https://github.com/c0dewhacker/Roomer/commit/ec441c51048f09415e7284eb2c544c2dca2e4a2a))
* guest check-in token leaked to admins; ballot decline race; timezone display retrofit ([a3a8348](https://github.com/c0dewhacker/Roomer/commit/a3a83487d264118d144313f8f1b6123c47fcb9ed))
* **guest-booking:** reschedule/cancel never notified the guest; token outlived cancellation ([c93f094](https://github.com/c0dewhacker/Roomer/commit/c93f0940ba182819b7328cdda0dadbfbc01a9a2a))
* HSTS header sent unconditionally, including over plain HTTP in dev ([29e6575](https://github.com/c0dewhacker/Roomer/commit/29e6575cb548c5a4d47bdc1db9d7ab874d402b1f))
* **ical:** guest emails carried no calendar attachment; ICS lacked ORGANIZER/ATTENDEE; line-folding could corrupt non-ASCII text ([4ddb929](https://github.com/c0dewhacker/Roomer/commit/4ddb9299e4c1c9f82b1205f82af7a4cfe8a21e5c))
* ICS invite generation didn't escape a lone carriage return, enabling property injection ([5ac0c98](https://github.com/c0dewhacker/Roomer/commit/5ac0c98fd95ee8488eec26872f31662b2e960296))
* interactive LDAP login and SCIM never populated manager data; SSO manager resolution could flap a correct link back to null ([c0b5d4e](https://github.com/c0dewhacker/Roomer/commit/c0b5d4e17edfd2a08cf274d86674f12a2da5a5a4))
* LDAP directory sync's mass-deactivation could block an org's last active Super Admin ([71bcc9c](https://github.com/c0dewhacker/Roomer/commit/71bcc9ca91b65352509a0d6e618d64302894cad6))
* make-available, SCIM user lifecycle, recurring booking creation, and bulk-import never fired their webhooks ([40dcb88](https://github.com/c0dewhacker/Roomer/commit/40dcb88431defed32de6811a342d1d590b8a97e5))
* **manager-requests:** approve/reject/cancel raced unconditional updates, could grant-then-overwrite ([1e882b4](https://github.com/c0dewhacker/Roomer/commit/1e882b4cda31bbe176132e907901a898f1f4b931))
* org settings leaked the SMTP password; 8 config routes had lost-update races ([501fb24](https://github.com/c0dewhacker/Roomer/commit/501fb241cd3895dd4fa1c5ccee75779a29360d58))
* **pwa:** failed push registration left a phantom "enabled" state; floor page discarded good cached data on any refetch error ([ae9e7f2](https://github.com/c0dewhacker/Roomer/commit/ae9e7f2f943a7e9bffe2d778be3dab1111ab2dc4))
* **pwa:** service worker updates never actually got pushed to open tabs ([224c572](https://github.com/c0dewhacker/Roomer/commit/224c57224bd8b66a61060510c42eb47e911e5db7))
* **qr:** scan-to-book end-of-day cap used the server's timezone, not the desk's building ([f2c1fd7](https://github.com/c0dewhacker/Roomer/commit/f2c1fd713bdc0f351166ecf175dec3661d51858c))
* queue-join race let a user double-book a slot; blocked users could still claim ([24ccb68](https://github.com/c0dewhacker/Roomer/commit/24ccb688f2be9f3c58c54c906ebf56b1fd940132))
* **queue:** floor/asset/user cleanup sweeps ignored PENDING_APPROVAL bookings ([e2865e4](https://github.com/c0dewhacker/Roomer/commit/e2865e41efa5acdff976a934086d9be22e6659d5))
* **queue:** lease-expiry cron compared a date-only field as a raw UTC instant ([39ad83b](https://github.com/c0dewhacker/Roomer/commit/39ad83b618a45d6fedc2d7668091edc65ac6c204))
* **recurring:** cancelling/shortening a series left PENDING_APPROVAL occurrences resurrectable ([b0069dc](https://github.com/c0dewhacker/Roomer/commit/b0069dc3c33a8e0b3811d8751ebb9cb303516365))
* replacing the org logo/favicon never visibly updated anywhere in the app ([7d53d02](https://github.com/c0dewhacker/Roomer/commit/7d53d024a6f7767588ee992378af9955c4d7f8a9))
* **reports:** weekly digest ignored org timezone; no duplicate-send guard; audit CSV truncated silently ([d456dc6](https://github.com/c0dewhacker/Roomer/commit/d456dc63bd28b7c128fe0a8b71ace937a4ea363d))
* SCIM PUT skipped deprovision cleanup; last-admin guard had a TOCTOU race ([688a71a](https://github.com/c0dewhacker/Roomer/commit/688a71a36023f54284432931b9da280ab46af082))
* **scim:** active-boolean truthy bug could silently reactivate a blocked user ([83e4163](https://github.com/c0dewhacker/Roomer/commit/83e41631064a09d427ea6453d308be3fd4709db0))
* **scripts:** key rotation only covered 1 of 3 encrypted-secret tables, and never actually worked ([d6fccbe](https://github.com/c0dewhacker/Roomer/commit/d6fccbe311242db9023c6505334456e711ffa32a))
* **settings:** auth-provider save swallowed backend field-level errors ([aac56b1](https://github.com/c0dewhacker/Roomer/commit/aac56b15af4185e0369323846ae905c8c89942eb))
* SSO account takeover; manager-request and bulk-import races; SCIM email collision ([42a3810](https://github.com/c0dewhacker/Roomer/commit/42a38109269947b3d071535418a332e7e6dc1e1d))
* **subscriptions:** floor-subscription zone replace was a lost-update race ([c1c41c8](https://github.com/c0dewhacker/Roomer/commit/c1c41c8952f353945e1bf0e1f092c376e4782a39))
* **timezone:** working-hours enforcement trivially bypassed by crossing local midnight ([111a6b4](https://github.com/c0dewhacker/Roomer/commit/111a6b434dff35a852a8cf1a69e304478b014204))
* transfer/swap acceptance never cancelled the old calendar invite; series cancel could target the wrong occurrence after a reschedule ([e88a12f](https://github.com/c0dewhacker/Roomer/commit/e88a12f6bbf5098973009757dee91fe4f370a639))
* **users:** colleague picker ignored visibleInColleagueSearch opt-out ([2f9666f](https://github.com/c0dewhacker/Roomer/commit/2f9666f58a741ed41964388b4ad5068595fe3607))
* **users:** push notification opt-out was silently stripped, never actually persisted ([ac9d7c2](https://github.com/c0dewhacker/Roomer/commit/ac9d7c26cb015acf90c2c036caa2c58dcc028b34))
* **users:** resource-role grants could be duplicated, surviving a believed-complete revoke ([e8beb99](https://github.com/c0dewhacker/Roomer/commit/e8beb992f4b4c3ffdb3314d2daca1281a713b13a))
* web push subscription endpoints accepted any URL, enabling SSRF ([938717c](https://github.com/c0dewhacker/Roomer/commit/938717c763f159cd732323c2e8f29cc199f72749))
* webhook test ping silently no-op'd on a disabled endpoint ([9fcac61](https://github.com/c0dewhacker/Roomer/commit/9fcac6162a21b840dc62b8aa8a8485fa3a85433e))
* **webhook:** a batch's one failed delivery duplicated/faked every sibling job ([0a2cfc7](https://github.com/c0dewhacker/Roomer/commit/0a2cfc7cfb54a040d0523b989fb6187b6d9b5dbf))
* **webhooks:** bracketed IPv6 literals always rejected; ping left un-audited ([fbac7a2](https://github.com/c0dewhacker/Roomer/commit/fbac7a292de0addd38e218f89aec7acf5154b4ac))


### Miscellaneous

* release 1.0.0 ([5fad936](https://github.com/c0dewhacker/Roomer/commit/5fad936383044239c3e1320e15a1672ad73feb3c))

## [0.5.3](https://github.com/c0dewhacker/Roomer/compare/v0.5.2...v0.5.3) (2026-08-18)


### Bug Fixes

* admin bookings report silently dropped buildingId whenever floorId was also supplied ([0acccd7](https://github.com/c0dewhacker/Roomer/commit/0acccd7fc72872c9c3a344d78673319d10039baf))
* asset amenity filtering was case-sensitive, silently splitting one amenity into two non-matching values ([a31d7c1](https://github.com/c0dewhacker/Roomer/commit/a31d7c1aa6b998e799819de0ccc0aae0c523e78d))
* check-in button was enabled hours before a booking actually started ([6ffc346](https://github.com/c0dewhacker/Roomer/commit/6ffc346c230db0af99d87e6105d9f3f7e6ef2646))
* FLOOR_AVAILABLE in-app notifications were unclickable dead ends ([f4d1b81](https://github.com/c0dewhacker/Roomer/commit/f4d1b818868a8c27425e575e0d488772ecde4b29))
* floor-plan layout save sent every asset's position, not just the ones dragged ([f3181b9](https://github.com/c0dewhacker/Roomer/commit/f3181b97492ddbe0489897e95d478ee7e5e23d7b))
* group card grid showed stale member/access counts after editing in the detail sheet ([fb39ae4](https://github.com/c0dewhacker/Roomer/commit/fb39ae424b80c27a5d233e9569e0f5ea309abfb6))
* OIDC login always failed - the state/nonce session cookie was SameSite=Strict ([f932621](https://github.com/c0dewhacker/Roomer/commit/f932621848304e57de4f8b887128a8e3507bc9b3))
* promoting a queue entry never compacted the positions still waiting behind it ([f92e5d4](https://github.com/c0dewhacker/Roomer/commit/f92e5d485c34a215c4a47182c6bd58dbd25882d3))
* replacing an asset category icon deleted the file it had just written ([841babd](https://github.com/c0dewhacker/Roomer/commit/841babdbf87001b336204e2732e2fe6a69104410))
* SAML email fallback accepted an opaque NameID with no validation ([0e7883c](https://github.com/c0dewhacker/Roomer/commit/0e7883cc41fa81a5905db37b2e7835092c0005dc))

## [0.5.2](https://github.com/c0dewhacker/Roomer/compare/v0.5.1...v0.5.2) (2026-08-18)


### Bug Fixes

* **api:** Summary, Status Breakdown, and Peak Days reports ignored the Building filter ([e8a1a63](https://github.com/c0dewhacker/Roomer/commit/e8a1a63b47294b71e18250d6b6e666feb77c00fb))
* asset deletion silently destroyed future bookings; utilisation reports undercounted multi-day bookings ([291ef3b](https://github.com/c0dewhacker/Roomer/commit/291ef3b8267f1376f96aa9e7e6f95375228d2b05))
* blocking a user left their bookings, desk assignment, and queue entries dangling ([fd575f5](https://github.com/c0dewhacker/Roomer/commit/fd575f5a4f8f97b16e2c0188177e973915f8ef0a))
* building deletion leaked lease document files and left recurring rules stuck ACTIVE ([931efbf](https://github.com/c0dewhacker/Roomer/commit/931efbfc415734a30d53e22f11e0b1753dde00d2))
* bulk desk assignment never notified newly-assigned users ([f3753f3](https://github.com/c0dewhacker/Roomer/commit/f3753f33a0fa4bb55882c61e95b4eb2e6cc9f80d))
* bulk import discarded the entire batch on a single duplicate asset_tag ([a64c4e2](https://github.com/c0dewhacker/Roomer/commit/a64c4e26e6505060ba940277a42136c2bf4355f7))
* cancelling a recurring booking series sent no notification and no calendar cancellation ([097b63b](https://github.com/c0dewhacker/Roomer/commit/097b63b0676968bba7aa8db6ffbf1f39ea3f0c43))
* My Bookings upcoming/past split used server-local time instead of UTC ([1819426](https://github.com/c0dewhacker/Roomer/commit/1819426daf92f86da703e2a468c32bd5d5a1cd53))
* no-show release sent no calendar cancellation for the released booking ([9315340](https://github.com/c0dewhacker/Roomer/commit/931534047f2067fa7aafcbee0131cc2f54ed57e6))
* recurring booking and lease date ranges displayed one day early for negative-UTC-offset viewers ([7566921](https://github.com/c0dewhacker/Roomer/commit/75669215af7c489747b8e29c88be974f268caf79))
* Reports page showed misleading empty states to building admins for SUPER_ADMIN-only widgets ([700f3dd](https://github.com/c0dewhacker/Roomer/commit/700f3dd25715969b47daf674f6a9555ed89fef90))
* rescheduling a booking reused the same ICS SEQUENCE, so some calendar clients ignored the time change ([ec698ce](https://github.com/c0dewhacker/Roomer/commit/ec698cebc67f263cd0befb6afc085e3c4dfc0aad))
* **web,api:** Who's In couldn't disambiguate a person's multiple same-day bookings ([68ebeeb](https://github.com/c0dewhacker/Roomer/commit/68ebeeba2dda089d9fe9b0ff4c78058b46aaced8))

## [0.5.1](https://github.com/c0dewhacker/Roomer/compare/v0.5.0...v0.5.1) (2026-08-18)


### Bug Fixes

* **api:** "Direct role" group mapping could not be saved ([ed8ca90](https://github.com/c0dewhacker/Roomer/commit/ed8ca90ac8d6a2efb8599ab8b29f943107a1fb30))
* **api:** a user could be assigned as building manager twice ([5b50c27](https://github.com/c0dewhacker/Roomer/commit/5b50c27b7e47a4444528384fb0158fa834c6f179))
* **api:** admin-cancelled and no-show emails used the generic cancellation copy ([049346d](https://github.com/c0dewhacker/Roomer/commit/049346d18ac48bb7eb22f26f429575814dd3e18b))
* **api:** asset secondary zones had no floor-scoping check ([942c22a](https://github.com/c0dewhacker/Roomer/commit/942c22af615cb6a69983fe177d5c336a5222387d))
* **api:** assigning a disabled asset silently made it bookable again ([2342ef2](https://github.com/c0dewhacker/Roomer/commit/2342ef2e66e2712540c735047fc58992c62e6c34))
* **api:** Department Activity and Manager Roll-up reports ignored the Building filter ([5521109](https://github.com/c0dewhacker/Roomer/commit/55211095589a03fca0cb5a4d6ee26d1e4d71bbd1))
* **api:** disabling a webhook endpoint didn't stop its in-flight retries ([83ea1af](https://github.com/c0dewhacker/Roomer/commit/83ea1af17dcb6fa4e9559387e256f91d63ea8713))
* **api:** expire-queue-entries could stomp a just-promoted entry back to EXPIRED ([8f1ae80](https://github.com/c0dewhacker/Roomer/commit/8f1ae809a9a7118fbbe11bf30fd22403e608854e))
* **api:** failed category icon replacement destroyed the working icon ([93ef813](https://github.com/c0dewhacker/Roomer/commit/93ef813814a9d0cce94f1791db416304d8946ae9))
* **api:** failed floor plan replacement destroyed the working plan ([2afb6c2](https://github.com/c0dewhacker/Roomer/commit/2afb6c2d79a8ca54a9cb4779a45b10a5e3e3a1cc))
* **api:** favourited assets stayed visible after losing floor access ([5c601dd](https://github.com/c0dewhacker/Roomer/commit/5c601ddf964c7e1a5911e3d7c06c3885111d363b))
* **api:** OIDC could be enabled with no client secret, breaking login ([247537a](https://github.com/c0dewhacker/Roomer/commit/247537a4a0bd45c0cba24622163994b2c06fa07f))
* **api:** renaming a department to a duplicate name returned "not found" ([4c985cc](https://github.com/c0dewhacker/Roomer/commit/4c985cc0b6d65e91807c77f3c756fdc9c8caef0f))
* remove the fully-dead ASSET_DUE_RETURN notification type ([#200](https://github.com/c0dewhacker/Roomer/issues/200)) ([eff8b4f](https://github.com/c0dewhacker/Roomer/commit/eff8b4fd0eac7bef2a7a66a1f0debdca3854fca4))
* **web,api:** floor plan assets could be dragged off-canvas with no recovery ([#207](https://github.com/c0dewhacker/Roomer/issues/207)) ([67dc629](https://github.com/c0dewhacker/Roomer/commit/67dc62905263714a3e8c9fac15af270d494e5f4e))
* **web:** bulk asset-assignment CSV had no client-side row cap or field errors ([a44fa0d](https://github.com/c0dewhacker/Roomer/commit/a44fa0de0699cb0cadde73665d23848951cedeb2))
* **web:** bulk import preview missed asset_category in validation ([4735f04](https://github.com/c0dewhacker/Roomer/commit/4735f0476fb97b5e853e28e124ba687d698f60f3))
* **web:** clarify colleague-search opt-out doesn't extend to the floor plan ([cac0423](https://github.com/c0dewhacker/Roomer/commit/cac0423be8dc043ed8b148ffc7e4ca0701dd4477))
* **web:** department rename left the open sheet showing the old name ([a8c0bc0](https://github.com/c0dewhacker/Roomer/commit/a8c0bc00e725125c26a04be079e6a2bdd8cc8fb5))
* **web:** floating nav's utility pill overlapped page content ([8273ba3](https://github.com/c0dewhacker/Roomer/commit/8273ba3f0b27438598d4dfa700383de47ba1c5b0))
* **web:** floor page rendered a blank shell when access was denied ([de2bdd1](https://github.com/c0dewhacker/Roomer/commit/de2bdd18015fb06e89abb7863918ce1559e717d5))
* **web:** group Super Admin warnings falsely claimed manual members get the role ([4d78708](https://github.com/c0dewhacker/Roomer/commit/4d787082550d0d6481536afb899c5075c62b2066))
* **web:** LDAP sync per-entry errors were shown only in a toast ([1e455b1](https://github.com/c0dewhacker/Roomer/commit/1e455b17ebda2e48633951ee1e324ebb5687a6cf))
* **web:** My Assets had no location or action for assigned desks ([#216](https://github.com/c0dewhacker/Roomer/issues/216)) ([b65dbc3](https://github.com/c0dewhacker/Roomer/commit/b65dbc336c774de617f542e668f99f68ebb4f608))
* **web:** rail nav's flyout panel squeezed page content unreadable on mobile ([df68171](https://github.com/c0dewhacker/Roomer/commit/df68171c2423801cfa39aaa697c710a65eae692a))
* **web:** recurring booking cards showed raw UTC times, not local ([5af4dec](https://github.com/c0dewhacker/Roomer/commit/5af4dec9313e2f7f820b94707a0223d9a935262c))
* **web:** sessions silently expired after 8h regardless of activity ([#208](https://github.com/c0dewhacker/Roomer/issues/208)) ([c269e31](https://github.com/c0dewhacker/Roomer/commit/c269e31085978c2b61f58f68fbbd50c5b8efd867))
* **web:** top nav's Buildings/Admin were completely unreachable on mobile ([f1c7366](https://github.com/c0dewhacker/Roomer/commit/f1c73665f62a40921445c1151fe054a971186169))

## [0.5.0](https://github.com/c0dewhacker/Roomer/compare/v0.4.0...v0.5.0) (2026-08-17)


### Bug Fixes

* **api:** check-in had no start-time validation ([6190c02](https://github.com/c0dewhacker/Roomer/commit/6190c0259d36dab40b5035b39d4750e84f04aae8))
* **api:** deleting a zone silently widened its subscriptions to floor-wide ([1432134](https://github.com/c0dewhacker/Roomer/commit/1432134acc3235588a007a4343068d1dec233481))
* **api:** deleting an in-use asset category crashed with a raw 500 ([7bd4fa4](https://github.com/c0dewhacker/Roomer/commit/7bd4fa4440ff1c17e7a032d9e7e0f20cb10bf297))
* **api:** GET /buildings missed group-granted building admins ([56d355b](https://github.com/c0dewhacker/Roomer/commit/56d355ba689c9dd5cc35491a31f68a46a3de765c))
* **api:** no-show release could cancel a booking someone checked into mid-cron ([a5b5dfb](https://github.com/c0dewhacker/Roomer/commit/a5b5dfb12b27e49d25dcffd577d9127158ff8c87))
* hold typescript at 6.0.3 — typescript-eslint has no TS7 support yet ([f20227a](https://github.com/c0dewhacker/Roomer/commit/f20227a4824b56b36a8853b1f15d2fe311e00e9a))
* node:26-alpine dropped corepack — install pnpm via npm instead ([a0d3773](https://github.com/c0dewhacker/Roomer/commit/a0d37734eae689c05775fff7910cbb972408e770))
* **web:** building edit dialog showed stale data from the previously-edited building ([98804c1](https://github.com/c0dewhacker/Roomer/commit/98804c1d88fd9c14dee38abf0d145fbc8addd93a))
* **web:** cancelling a recurring series left its occurrences showing as active bookings ([c04fd8d](https://github.com/c0dewhacker/Roomer/commit/c04fd8dd06c9047bffcade384fe9999ccd9a9890))
* **web:** category's "Bookable by default" setting had no effect ([d879a4e](https://github.com/c0dewhacker/Roomer/commit/d879a4e358cdd05d68c88d5716f6df3bbc4bfee8))
* **web:** email settings had no dirty-state tracking or client-side port validation ([8f8795a](https://github.com/c0dewhacker/Roomer/commit/8f8795af37ae4d2ce839eb0a0d16632552eab514))
* **web:** lease expiry badges flipped to "Expired" up to 14 hours early ([248b810](https://github.com/c0dewhacker/Roomer/commit/248b810ceb827731c4d80f6a8e9a3e8459b647d2))
* **web:** notification bell was inert, hard-capped at 30, and never refreshed ([c7624c0](https://github.com/c0dewhacker/Roomer/commit/c7624c0de12ddf2dfdc92cfc308752cfee640386))
* **web:** remove dead colleague-finder highlight state in FloorPage ([0a74aa8](https://github.com/c0dewhacker/Roomer/commit/0a74aa8f29991e4a5b9d9e280d35fb28dc141bd3))
* **web:** removing a building manager or access group had no confirmation ([6da41b8](https://github.com/c0dewhacker/Roomer/commit/6da41b8167a092f151be65b3e589ee07ef8fc1c1))
* **web:** removing a floor manager had no confirmation ([92b800f](https://github.com/c0dewhacker/Roomer/commit/92b800f6f39c674a2a0a261f7afa1118a1ce05ac))
* **web:** Suspend user was completely broken — sent an invalid enum value ([b963697](https://github.com/c0dewhacker/Roomer/commit/b96369734348ac9bc156bb342cb49cd6464753a6))
* **web:** webhook validation errors showed a generic toast instead of ([1432134](https://github.com/c0dewhacker/Roomer/commit/1432134acc3235588a007a4343068d1dec233481))
* **web:** Who's In defaulted to the wrong day for non-UTC-aligned local dates ([0181bb3](https://github.com/c0dewhacker/Roomer/commit/0181bb371ae7e7718bdd6b6340ff287a1021605f))


### Miscellaneous

* release 0.5.0 ([7202c6e](https://github.com/c0dewhacker/Roomer/commit/7202c6ed98e0d05444509027fe504123bb6ef937))

## [0.4.0](https://github.com/c0dewhacker/Roomer/compare/v0.3.18...v0.4.0) (2026-08-17)


### Bug Fixes

* bump sharp and nodemailer to patched versions ([c3d0994](https://github.com/c0dewhacker/Roomer/commit/c3d09949e8864553b5169fc037e59fc81a62af36))
* force-bump vulnerable transitive dependencies via pnpm overrides ([73e7fe5](https://github.com/c0dewhacker/Roomer/commit/73e7fe5b9eb175036addbc4974f24298a1af8b17))
* fix duplicate queue-promotion race condition ([501fcff](https://github.com/c0dewhacker/Roomer/commit/501fcff28748199ee8194140d5b3f0f001237736))
* neutralise CSV/formula-injection in admin report export ([f42665e](https://github.com/c0dewhacker/Roomer/commit/f42665efe2fc4a227f64b613d9ee0194a0740b77))
* cancelling a recurring series orphans queued users ([ae6e585](https://github.com/c0dewhacker/Roomer/commit/ae6e585bcdeb9e69c7412dd92d88b4e3b79f7163))
* invalidate existing sessions on password change ([ada8006](https://github.com/c0dewhacker/Roomer/commit/ada8006ef9accf4823560ff7c15b448f7919c5ef))
* rescheduling a booking doesn't free queued slots either ([186b3ff](https://github.com/c0dewhacker/Roomer/commit/186b3ff6b97b29ca9688e1e8206ce6ce1877340b))
* close Dependabot blind spots on Docker base images and Actions ([651b1d7](https://github.com/c0dewhacker/Roomer/commit/651b1d7a2a032f23ec082c06f699750c54f635dd))
* fourth unguarded queue promotion: POST /assets/:id/make-available ([a3f8d03](https://github.com/c0dewhacker/Roomer/commit/a3f8d03deafb296a6712e1db21feee9785720b8a))
* encrypt LDAP bind credentials and OIDC client secret at rest ([094e72c](https://github.com/c0dewhacker/Roomer/commit/094e72cbc742eb7954c31d06b552d5d6b3e064ab))
* floor-availability notification cooldown isn't race-safe ([a9e19d4](https://github.com/c0dewhacker/Roomer/commit/a9e19d46c5714fee1bc88a0afc27c0ed469d0451))
* rate-limit password-change endpoints ([18314b4](https://github.com/c0dewhacker/Roomer/commit/18314b468f90d12f232e86454d3886ca875f53e3))
* incremental manager-link resolution is case-sensitive on one side ([b76aaa6](https://github.com/c0dewhacker/Roomer/commit/b76aaa66f47cdaab1e99d3c3269f8275217faea1))
* bump postcss to patched version (new Dependabot alert) ([cc8e533](https://github.com/c0dewhacker/Roomer/commit/cc8e5338fba1afd47da75dd8e85686ec479f4cd5))
* rescheduling a booking never notifies the owner or updates their calendar ([8bff10d](https://github.com/c0dewhacker/Roomer/commit/8bff10ddde2eddf60b03089510d4be738bbb120b))
* reject the well-known SESSION_SECRET/ENCRYPTION_KEY docker-compose defaults ([6178e5a](https://github.com/c0dewhacker/Roomer/commit/6178e5a0214cb67f32edf413985861647a0ca2fa))
* authentication email lookups are case-sensitive ([25c42b9](https://github.com/c0dewhacker/Roomer/commit/25c42b92a03182f729694594e3f40c4fd92a49c7))
* fix(web): mobile nav drawer drifted out of sync with desktop nav ([f99140d](https://github.com/c0dewhacker/Roomer/commit/f99140df4f197e415eff234626dc41c72bac47b9))
* refactor(web): split the Settings mega-page into 5 focused tabs ([87eb935](https://github.com/c0dewhacker/Roomer/commit/87eb93543c759ca67151b1ce4766686a81c8e49e))
* floor-viewing endpoints skip the floor-level access restriction ([8569029](https://github.com/c0dewhacker/Roomer/commit/85690297f3445f3d64d0a15dc05a81b35a04c9cd))
* favouriting an asset skips group/floor access control ([ccfbe10](https://github.com/c0dewhacker/Roomer/commit/ccfbe10f67340b8fe1204516e828198417ed5940))
* bump hono to patched version (new Dependabot alert) ([28c7619](https://github.com/c0dewhacker/Roomer/commit/28c76192b63a5accf587d5ad0fe8153f80cabca4))
* bulk asset-assignment import is case-sensitive on email ([645474d](https://github.com/c0dewhacker/Roomer/commit/645474d1e563df2018924431645caf85a728cb5c))
* remove dead requireBuildingAdmin/requireFloorRoleForAsset ([b532fb3](https://github.com/c0dewhacker/Roomer/commit/b532fb3333a1a6c906953a5a2eaa0e1f3c1a4d23))
* raise fast-uri override floor (new Dependabot alert) ([5a9e3f4](https://github.com/c0dewhacker/Roomer/commit/5a9e3f4ee938fcc6ab61fd40e9f0a695193d2c73))
* recurring bookings ignored the booker's timezone entirely ([bc5df5b](https://github.com/c0dewhacker/Roomer/commit/bc5df5b00ba9a610ad957d5e80313ed6dda1fd39))
* file-serving hardening: nosniff header + fastify/static CVE bump ([082d6a9](https://github.com/c0dewhacker/Roomer/commit/082d6a9c38b9206a34c6109342ef537b20a4503b))
* pin webhook delivery connections to close DNS-rebinding TOCTOU gap ([383da76](https://github.com/c0dewhacker/Roomer/commit/383da761f7db26ef479371bf53b89da850e98b4e))
* SCIM group-member removal silently no-ops for RFC 7644 path-filter form ([14f0307](https://github.com/c0dewhacker/Roomer/commit/14f0307e6a793790fb8fc7dacb31564a3d54f27b))
* block SCIM from modifying membership of privilege-granting groups ([68faaae](https://github.com/c0dewhacker/Roomer/commit/68faaaea0c4ffeeaf92f0a6cae3b9b93ea15a537))
* global error handler was never applied — raw errors leaked to clients app-wide ([fe4df54](https://github.com/c0dewhacker/Roomer/commit/fe4df545d945f06ec7c473aeaa74421c5b6a93ed))
* floor subscriptions ignored floor-level access restrictions ([97f53f0](https://github.com/c0dewhacker/Roomer/commit/97f53f046891d62e948f438010b0f8ffe580bc2f))
* building detail leaked floor-restricted floors to unauthorized users ([4e81a23](https://github.com/c0dewhacker/Roomer/commit/4e81a237f32802cb69e4a193752cd7c3a8d3464b))
* PUT /zones/:id let zoneGroupId reference a group on a different floor ([9f2b671](https://github.com/c0dewhacker/Roomer/commit/9f2b671d21f2918b19afef4ca40164b4f95f8402))
* icon-only user-menu and mobile-menu buttons had no accessible name ([1b1db8c](https://github.com/c0dewhacker/Roomer/commit/1b1db8cb5da9979be814e322c3ee178c39aa5f45))
* rail/floating nav: theme toggle and close-panel buttons had no accessible name ([bff8530](https://github.com/c0dewhacker/Roomer/commit/bff85309e69323912f0c173e920d01840ccfd119))
* recurring-availability day check off-by-one rejected valid bookings ([ca761d8](https://github.com/c0dewhacker/Roomer/commit/ca761d87ba0a725f9a58977a2ef0baf8f4d6b52a))
* rescheduling a booking never re-checked bookability ([4fae342](https://github.com/c0dewhacker/Roomer/commit/4fae34270a6d294c0a5100a7b76e0b90ca53329d))
* recurring bookings on an assigned-but-available desk always rejected ([79c88fb](https://github.com/c0dewhacker/Roomer/commit/79c88fbd58b438c3b65d1dab3d3cab545cf013f1))
* no-show release wrongly exempted borrowed bookings on assigned desks ([4d545a8](https://github.com/c0dewhacker/Roomer/commit/4d545a8bb7fc0a105e8cb15f3c7ccf28c95aaae6))
* expired queue claim window never notified the user who lost it ([e22537d](https://github.com/c0dewhacker/Roomer/commit/e22537dd5de385aeb6e00512f16b05853161c799))
* assigning an asset to a user never notified them ([82ce72d](https://github.com/c0dewhacker/Roomer/commit/82ce72d86bae220b3229db50f05ff5a67f6e7e89))
* permanent desk/asset assignment never notified the assignee ([f785699](https://github.com/c0dewhacker/Roomer/commit/f78569979bbf4832dfad6273d2f79735040dfa38))
* whereabouts/colleague-finder leaked floor-restricted floors ([d34424c](https://github.com/c0dewhacker/Roomer/commit/d34424c3bbe5a9077dd69e3c2fbbaf379291dd26))
* bulk user import could silently demote the last active super admin ([cb12951](https://github.com/c0dewhacker/Roomer/commit/cb1295198560cb6ac11d2e2056b0abf382516f9b))
* no-show release notification had no preference control ([d1adbf2](https://github.com/c0dewhacker/Roomer/commit/d1adbf20249a0fa8f91918913a32328279d7319b))
* bulk user import rejected every row with a blank password or role cell ([a0b66e9](https://github.com/c0dewhacker/Roomer/commit/a0b66e9803d1dfac2f67fd4ac014efc2076a355a))
* GET /analytics/departments 500'd on every call — Reports page department breakdown was fully broken ([e6c4ef7](https://github.com/c0dewhacker/Roomer/commit/e6c4ef7315f4b8b7a8c950ae67041e58527e5156))
* GET /analytics/manager-rollup 500'd whenever a manager had direct reports ([5ace9fc](https://github.com/c0dewhacker/Roomer/commit/5ace9fc7a19ed21cd275d5bc12d9b6c3d3bb9f56))
* bulk building/floor/zone/asset import rejected rows with a blank asset_status cell ([a36015d](https://github.com/c0dewhacker/Roomer/commit/a36015d8b976c7cf1a16afb5950e1f378835b9cf))
* floor plan showed assigned desks as unbookable on their owner's recurring-available days ([3e7f817](https://github.com/c0dewhacker/Roomer/commit/3e7f817738ed2add8cb53d3d981d8f643e9e8f09))
* SCIM user lookups were case-sensitive on email — could duplicate accounts ([f92a09d](https://github.com/c0dewhacker/Roomer/commit/f92a09d8b2ef9ac2fb5eb8d0b604ef149a6e3543))
* IdP group sync could silently demote the org's last active super admin ([5157b96](https://github.com/c0dewhacker/Roomer/commit/5157b96c2143f1c76444ef8ab2134e311abefda4))
* asset-assignment CSV export was a second unprotected formula-injection vector ([c1579da](https://github.com/c0dewhacker/Roomer/commit/c1579dae6357211414a7c1827d40f5cc916b4d0d))
* in-app notification bell showed raw ISO timestamps instead of readable dates ([c177784](https://github.com/c0dewhacker/Roomer/commit/c177784f61d15847d0abc847a0b373d582b5d8ca))
* JWT not-blocked negative-cache grew unbounded over process lifetime ([344d15c](https://github.com/c0dewhacker/Roomer/commit/344d15ca519fbe6d0a15fafa3113595c54b99e08))
* SCIM PUT/PATCH could set an existing user's email to an unvalidated string ([d0968e7](https://github.com/c0dewhacker/Roomer/commit/d0968e738d4654ae882e9b43196e265433ff7911))
* every admin settings tab loaded fully collapsed, hiding the settings it exists to show ([7f49e0a](https://github.com/c0dewhacker/Roomer/commit/7f49e0a69f5f40a4ceccbc894431b5cca03e1faf))
* rescheduling a booking to an inverted time range crashed with a raw 500 ([db8fd79](https://github.com/c0dewhacker/Roomer/commit/db8fd794917207d615e8689043c035b0eff8c939))
* building leases had no date-ordering validation at all — same partial-update gap as bookings, plus create had none ([ccb143f](https://github.com/c0dewhacker/Roomer/commit/ccb143f8ba0f00223ce5626ac4068efaf58ee352))
* lease creation/edit errors were swallowed into generic unhelpful toasts ([3524ded](https://github.com/c0dewhacker/Roomer/commit/3524ded4fc45817413864b58f9cb88cd70aee6a8))
* admin mutation errors across 14 files showed a generic message instead of the real API error ([945fd50](https://github.com/c0dewhacker/Roomer/commit/945fd50ad7e654ec35c0690c8f9fb06bf6fdcf0f))
* permanent desk assignment silently dropped RESTRICTED gating on unassign ([5a429c3](https://github.com/c0dewhacker/Roomer/commit/5a429c3e0075a02d576820bac92a79d14795a137))
* maxAdvanceBookingDays and maxBookingsPerUser were configurable but never enforced ([f4ce772](https://github.com/c0dewhacker/Roomer/commit/f4ce77275361c4538265dbfb18083cbf8bdd5915))
* surface actual server error messages on remaining generic toasts ([974ed5f](https://github.com/c0dewhacker/Roomer/commit/974ed5fa6917a01be566a31bc6ff8dd7f5ce020d))
* SSO provider config could be saved incomplete and unusable ([d379412](https://github.com/c0dewhacker/Roomer/commit/d379412c08e4c1d9f70be4629e21e41adeef20c8))
* POST /assets crashed on any minimal payload and misreported the cause ([d44795a](https://github.com/c0dewhacker/Roomer/commit/d44795a9c83e596da2f17b5d35ba880f8eea7038))
* analytics working-day counts used local server time against UTC-parsed date ranges ([5a9c1dc](https://github.com/c0dewhacker/Roomer/commit/5a9c1dcf4eaf0f137d7a391fba2908eb955c53c0))
* Who's In avatar showed literal "undefined" for names with irregular spacing ([ac1bcac](https://github.com/c0dewhacker/Roomer/commit/ac1bcacec800871daeadf50a9524354b9ce17de2))
* login page could lock every user out entirely on a stale default-provider setting ([03bd4ef](https://github.com/c0dewhacker/Roomer/commit/03bd4efc24fef718bed643ada73188039b53dfd3))
* avatar initials showed literal "undefined" for names with irregular spacing, everywhere ([0dcd965](https://github.com/c0dewhacker/Roomer/commit/0dcd9650f24db6a6645cd1d0ac44c951b6576ad3))
* "My Assets" showed the entire org's equipment to admins and floor managers ([c19379b](https://github.com/c0dewhacker/Roomer/commit/c19379be07068c63135c6f6aceedd50c850cb75d))
* Export All report CSV mangled its own section headers ([b3fe7da](https://github.com/c0dewhacker/Roomer/commit/b3fe7da8b21bc9c273509e63dbad57ffc327267f))
* replace native window.confirm() with styled AlertDialog for the SUPER_ADMIN grant warning ([3ad9a3c](https://github.com/c0dewhacker/Roomer/commit/3ad9a3c215f926edf9b43d19315f1889706d89e6))
* replace window.confirm() with styled AlertDialog for Make Administrator ([2a21b7d](https://github.com/c0dewhacker/Roomer/commit/2a21b7de1bd8cac7fe97e19716057f696c036f9a))
* notification bell showed "No notifications yet" while still loading ([aa38c18](https://github.com/c0dewhacker/Roomer/commit/aa38c18755d4006c5da6154fe353ceff815449c4))
* AccessSummaryDialog silently rendered blank on a failed fetch ([671f042](https://github.com/c0dewhacker/Roomer/commit/671f0425d0425bf8ede3295d208e134aba8d3aca))
* floor/building managers could never place an unplaced asset onto their floor ([e9707f8](https://github.com/c0dewhacker/Roomer/commit/e9707f83ead82407c610e007cdb2009c05a832a7))
* bulk asset import silently misplaced rows with an unmatched zoneName ([dd7ce41](https://github.com/c0dewhacker/Roomer/commit/dd7ce41d4ba24e6d45f0cd8e5471ca25d684991c))
* QUEUE_CLAIM_EXPIRING notification was never sent (closes #199) ([41ae8de](https://github.com/c0dewhacker/Roomer/commit/41ae8ded68e1fd1a7a8edea48b3ed6c70c801c38))
* remove "Asset due for return" preference toggle — controls a notification that can never fire ([4e24855](https://github.com/c0dewhacker/Roomer/commit/4e248552579f0de9ac9897ab8ed81bcaa58d9f33))
* deleting a floor or building left its bookings CONFIRMED (partial fix for #205) ([8732a63](https://github.com/c0dewhacker/Roomer/commit/8732a63bf2ad27e58a8979c0ea375bcc22eddcd8))
* remove dead AssetAssignment (equipment-checkout) model — resolves #201 ([4d4dc23](https://github.com/c0dewhacker/Roomer/commit/4d4dc23e7ab85a022d03993892c4fc7980034abc))
* deleting a zone made its assets invisible everywhere — resolves #206 ([2b799bf](https://github.com/c0dewhacker/Roomer/commit/2b799bf3d3a6ebb592db75c650e3c35e056e3efe))
* lease end date could never be cleared once set ([43186f9](https://github.com/c0dewhacker/Roomer/commit/43186f992062b0bd7bf8369645dfd29351e676f4))
* deleting a floor or building orphaned its floor plan files on disk forever ([6dd7475](https://github.com/c0dewhacker/Roomer/commit/6dd7475ee5c63bc8efcc85acdd07f8725b9c09dd))
* a one-off booking could be created or rescheduled for a slot already over ([104cdf6](https://github.com/c0dewhacker/Roomer/commit/104cdf6add7c40be2d44ea8b61cbeb8f6ea4c559))
* floor plan editor's "Save Layout" button stayed stuck forever after saving ([9f6589b](https://github.com/c0dewhacker/Roomer/commit/9f6589baf8a034714e37a440f275cc9eebbef31a))
* desk panel's Cancel Booking and Leave Queue had no confirmation ([d476360](https://github.com/c0dewhacker/Roomer/commit/d476360b37ca419300d97d18acf2ce379dde8389))
* queue position and claim-deadline UI never refreshed on their own ([4d76f8f](https://github.com/c0dewhacker/Roomer/commit/4d76f8fa361ff76b911722ac527857232cd93e7d))
* floor asset bulk-import blocked entirely by a single bad CSV row ([17e9861](https://github.com/c0dewhacker/Roomer/commit/17e986161fe2f4cb2219327f6dbb24c38febe0c8))
* login always showed "Invalid email or password", hiding the real reason ([41a566c](https://github.com/c0dewhacker/Roomer/commit/41a566c06556542052bd9335a3a6a0424e7df4d8))
* enabling an SSO provider could bypass config-completeness validation entirely ([d1c9a3e](https://github.com/c0dewhacker/Roomer/commit/d1c9a3ed57629431b851a6c94748f1f9279c9166))
* floor managers could reach Leases/Reports admin pages that always 403 everything ([c006617](https://github.com/c0dewhacker/Roomer/commit/c00661724efb3c30e33fd0652de80a260efc1afa))
* webhook delivery log fetched each failure's reason but never showed it ([bdb876b](https://github.com/c0dewhacker/Roomer/commit/bdb876b8f16f240c1d2f42b0fc2e0ea4c2208c1b))
* org chart's "unresolved manager" count ignored managers who got blocked ([40496fc](https://github.com/c0dewhacker/Roomer/commit/40496fc84bf5fc3629999e89be179357bc481b06))
* login page ignored custom branding entirely, and clearing a branding text field silently kept the old value ([da98c2c](https://github.com/c0dewhacker/Roomer/commit/da98c2c300fedc525fb92546ff3efd6e0c8fe4dc))
* SCIM token revocation had no confirmation ([d8cb520](https://github.com/c0dewhacker/Roomer/commit/d8cb5201fe20ff3f76a126fc2f360dbfceb0df9d))
* Branding settings had no unsaved-changes indicator ([434a71d](https://github.com/c0dewhacker/Roomer/commit/434a71ddc029e036992c481b8d5b822527a5d565))

## [0.3.18](https://github.com/c0dewhacker/Roomer/compare/v0.3.17...v0.3.18) (2026-06-10)


### Features

* **assets:** favourite assets ([#90](https://github.com/c0dewhacker/Roomer/issues/90)) ([#182](https://github.com/c0dewhacker/Roomer/issues/182)) ([9849b86](https://github.com/c0dewhacker/Roomer/commit/9849b864a843b850d878c0006cc8b5cd8d89d700))
* **assets:** recurring available days for assigned desks ([#158](https://github.com/c0dewhacker/Roomer/issues/158)) ([#183](https://github.com/c0dewhacker/Roomer/issues/183)) ([a6d1e5b](https://github.com/c0dewhacker/Roomer/commit/a6d1e5b7312052caccb403b2102f3c67c25b8ea7))
* **web:** group admin nav + keyboard-only focus rings ([#180](https://github.com/c0dewhacker/Roomer/issues/180)) ([6664ba4](https://github.com/c0dewhacker/Roomer/commit/6664ba44abe3a26a0be494904291d6f10dbe1abe))

## [0.3.17](https://github.com/c0dewhacker/Roomer/compare/v0.3.16...v0.3.17) (2026-06-09)


### Features

* manager-derived org hierarchy + side-by-side org chart ([#177](https://github.com/c0dewhacker/Roomer/issues/177)) ([590e959](https://github.com/c0dewhacker/Roomer/commit/590e95950444c9796675893a58677de48beb39ef))
* **settings:** UI-configurable SMTP, overridden by env vars at startup ([#176](https://github.com/c0dewhacker/Roomer/issues/176)) ([a4c13bd](https://github.com/c0dewhacker/Roomer/commit/a4c13bd553fda38b510b97c21fe2704d10a65531))

## [0.3.16](https://github.com/c0dewhacker/Roomer/compare/v0.3.15...v0.3.16) (2026-06-07)


### Features

* **analytics:** no-show rate KPI ([#71](https://github.com/c0dewhacker/Roomer/issues/71) / [#84](https://github.com/c0dewhacker/Roomer/issues/84)) ([#172](https://github.com/c0dewhacker/Roomer/issues/172)) ([32436c2](https://github.com/c0dewhacker/Roomer/commit/32436c2131085b371a90551e3dab083219a5a90a))
* **auth:** OIDC department attribute mapping ([#147](https://github.com/c0dewhacker/Roomer/issues/147)) ([#169](https://github.com/c0dewhacker/Roomer/issues/169)) ([cd8f1c0](https://github.com/c0dewhacker/Roomer/commit/cd8f1c04acf75433be03384c89cf193eea7c260d))
* **bookings:** check-in / no-show release ([#71](https://github.com/c0dewhacker/Roomer/issues/71)) ([#171](https://github.com/c0dewhacker/Roomer/issues/171)) ([9c39d9f](https://github.com/c0dewhacker/Roomer/commit/9c39d9f740528993bfc8563887e99e0d9f8f3db0))
* **calendar:** attach iCal invites to booking emails + download link ([#69](https://github.com/c0dewhacker/Roomer/issues/69)) ([#168](https://github.com/c0dewhacker/Roomer/issues/168)) ([00970bc](https://github.com/c0dewhacker/Roomer/commit/00970bc2ce0b2868f622ffa849e270f5a18b463d))
* colleague finder / "Who's In" with desk wayfinding ([#70](https://github.com/c0dewhacker/Roomer/issues/70)) ([#167](https://github.com/c0dewhacker/Roomer/issues/167)) ([dc3e7e4](https://github.com/c0dewhacker/Roomer/commit/dc3e7e40f928c358394f529c204256052772b68c))
* **floor:** amenity filtering on the floor plan ([#75](https://github.com/c0dewhacker/Roomer/issues/75)) ([#170](https://github.com/c0dewhacker/Roomer/issues/170)) ([ab8db1e](https://github.com/c0dewhacker/Roomer/commit/ab8db1e5cd639681171e03e07b0333c3bad87c57))
* **rbac:** clarity overhaul — provenance, symmetric access, inspectors ([#164](https://github.com/c0dewhacker/Roomer/issues/164)) ([4c31a6e](https://github.com/c0dewhacker/Roomer/commit/4c31a6ec6eba139d56dd728b968fdceb59cfdbaa))


### Bug Fixes

* **api:** close booking-integrity and auth/webhook security gaps ([#163](https://github.com/c0dewhacker/Roomer/issues/163)) ([c93bf10](https://github.com/c0dewhacker/Roomer/commit/c93bf10141ac25abf0a48bfb9ce250c3177ae2dc))

## [0.3.15](https://github.com/c0dewhacker/Roomer/compare/v0.3.14...v0.3.15) (2026-05-13)


### Features

* webhook support — HMAC-signed delivery, retry, admin UI ([#82](https://github.com/c0dewhacker/Roomer/issues/82)) ([b4bcd83](https://github.com/c0dewhacker/Roomer/commit/b4bcd838216d72d17ebc12ec6b44b47237e47181))
* webhook support ([#82](https://github.com/c0dewhacker/Roomer/issues/82)) ([c5ab03d](https://github.com/c0dewhacker/Roomer/commit/c5ab03d31fe4c31e286cb763cd63c1fd0b3591d0))
* **webhooks:** enrich payloads with human-readable data ([ec614f6](https://github.com/c0dewhacker/Roomer/commit/ec614f6705bd17045d9215182b0b39c59644922e))
* **webhooks:** show one-time secret in a confirmation modal ([df3b2ae](https://github.com/c0dewhacker/Roomer/commit/df3b2ae7cd7baf93295156c663271accf7024229))


### Bug Fixes

* **security:** bump fast-uri to 3.1.2 and hono to 4.12.18 ([26d4232](https://github.com/c0dewhacker/Roomer/commit/26d42325a7194ca915123c8e342bf7bb156f732f))
* **security:** bump fast-uri to 3.1.2 and hono to 4.12.18 via pnpm overrides ([511b04a](https://github.com/c0dewhacker/Roomer/commit/511b04a3f0953ef6d7f9844773e0bdfa35d5ea83))
* **webhooks:** match admin page layout — centered, max-w-4xl, title restored ([8b0b88a](https://github.com/c0dewhacker/Roomer/commit/8b0b88a43ddbe74cf5214cb78d5fb15ebb4c7933))
* **webhooks:** remove double titles, add page padding, switch to toggles ([b62f5bd](https://github.com/c0dewhacker/Roomer/commit/b62f5bd9200b0c2f090fddd7738b2af38c6e9e3e))

## [0.3.14](https://github.com/c0dewhacker/Roomer/compare/v0.3.13...v0.3.14) (2026-05-05)


### Features

* add department attribute field to LDAP and SAML settings UI ([3cbe04a](https://github.com/c0dewhacker/Roomer/commit/3cbe04a57c995c326d83b96e10c978b878a04ee3))
* add departments admin frontend ([4e25dd0](https://github.com/c0dewhacker/Roomer/commit/4e25dd093f4c2a3667925f979ce16657e1f1fc2c))
* building admin route access ([#73](https://github.com/c0dewhacker/Roomer/issues/73)) ([e88e213](https://github.com/c0dewhacker/Roomer/commit/e88e213b36b5d640f38995485a234bf66c1765f1))
* department hierarchy support ([#86](https://github.com/c0dewhacker/Roomer/issues/86)) ([ea9879b](https://github.com/c0dewhacker/Roomer/commit/ea9879b45580626ede746650d81b4c2e354adfce))
* department support ([#86](https://github.com/c0dewhacker/Roomer/issues/86)) ([056b595](https://github.com/c0dewhacker/Roomer/commit/056b5953246222dbd153dae2f9273754a972ec75))
* **reports:** add department activity table to analytics page ([a9cd810](https://github.com/c0dewhacker/Roomer/commit/a9cd81096aad7dc28f43e251d1ce607bfdeca13d))
* **users:** server-side pagination with configurable page size ([57c2ebf](https://github.com/c0dewhacker/Roomer/commit/57c2ebf22bb8c35160e81554135a1fc8acdb624d))
* **users:** server-side pagination with configurable page size ([3a46a2e](https://github.com/c0dewhacker/Roomer/commit/3a46a2e098076dcc98d4f06b6db57b5d434c2717))
* wire building admin access into floor/asset/analytics routes ([#73](https://github.com/c0dewhacker/Roomer/issues/73)) ([8add798](https://github.com/c0dewhacker/Roomer/commit/8add79838535574a4cbb6516cf43a19c6e610956))


### Bug Fixes

* allow building admins and floor managers to access their routes ([0a4dc19](https://github.com/c0dewhacker/Roomer/commit/0a4dc190bd99621e6c7c3dc6ec82e704d0ffe9ee))
* allow building admins and floor managers to access their routes ([2fe0fc7](https://github.com/c0dewhacker/Roomer/commit/2fe0fc77ac603c3e9551ed23e3efdfa66e8a661c))
* allow LDAP optional fields (syncBase) to be cleared via settings UI ([ff3ff5d](https://github.com/c0dewhacker/Roomer/commit/ff3ff5dded4020d9438322065482393af263a55a))
* allow LDAP optional fields (syncBase) to be cleared via settings UI ([a478117](https://github.com/c0dewhacker/Roomer/commit/a478117ebaa7f0666d1e320dd30c8249254cf58a))
* make PATCH /assets/:id and GET /buildings use isFloorManagerForFloor ([ffd8d16](https://github.com/c0dewhacker/Roomer/commit/ffd8d16d57e2165966ae4199f2d48040fffa13dd))
* **settings:** add departmentAttribute to LDAP and SAML config schemas ([5ea5aa0](https://github.com/c0dewhacker/Roomer/commit/5ea5aa065356e65508ac5782b337d8d678d29d3a))

## [0.3.13](https://github.com/c0dewhacker/Roomer/compare/v0.3.12...v0.3.13) (2026-05-03)


### Bug Fixes

* **ci:** generate Prisma client before build in dependency PR workflow ([a044f7c](https://github.com/c0dewhacker/Roomer/commit/a044f7cf7cd2d07c9686bbe20f6279c163dceda0))
* **ci:** generate Prisma client before build in dependency PR workflow ([8170dd8](https://github.com/c0dewhacker/Roomer/commit/8170dd80853ab66d162d1e2f7f025e874ab42a89))

## [0.3.12](https://github.com/c0dewhacker/Roomer/compare/v0.3.11...v0.3.12) (2026-05-03)


### Bug Fixes

* resolve all ESLint errors blocking CI ([435fc25](https://github.com/c0dewhacker/Roomer/commit/435fc259f848d0918317a4cdbe5f584cf19cd6f5))
* resolve all ESLint errors blocking CI lint check ([d20019d](https://github.com/c0dewhacker/Roomer/commit/d20019d4effec4231de9c3ba1fd0233c7a5df8db))

## [0.3.11](https://github.com/c0dewhacker/Roomer/compare/v0.3.10...v0.3.11) (2026-05-02)


### Features

* add iconUrl field to AssetCategory schema and types ([4c53c32](https://github.com/c0dewhacker/Roomer/commit/4c53c328aaf8766d418564fcc512b9d63067022d))
* add per-notification-type preference toggles ([88ddc41](https://github.com/c0dewhacker/Roomer/commit/88ddc41939be33588ed9a9955f33ce8f104c26ce)), closes [#81](https://github.com/c0dewhacker/Roomer/issues/81)
* **api:** add category PATCH/DELETE/icon upload routes; include category in floor availability response ([7e45231](https://github.com/c0dewhacker/Roomer/commit/7e452315140f0332c5e7afccd75482717f9d83d1))
* **api:** add saveCategoryIcon storage helper ([1f80573](https://github.com/c0dewhacker/Roomer/commit/1f8057314630d358f9ac9612943dd7d1d8b5082b))
* customisable asset category icons ([92a2f99](https://github.com/c0dewhacker/Roomer/commit/92a2f992b63382ef137bcff166b59eef48a64d53))
* per-notification-type email and in-app preference toggles ([0316efa](https://github.com/c0dewhacker/Roomer/commit/0316efacde97585a4446bf3b231dec15d3089add))
* **web:** add updateCategory, deleteCategory, uploadCategoryIcon API methods ([81748be](https://github.com/c0dewhacker/Roomer/commit/81748beeeebb160220360afb968a148c2b172ee5))
* **web:** render uploaded category icon images on floor plan canvas ([629d81f](https://github.com/c0dewhacker/Roomer/commit/629d81f158a53645e56f4140c22223a80bf04a2b))
* **web:** update category admin UI with edit, icon upload, and correct delete endpoint ([1763a04](https://github.com/c0dewhacker/Roomer/commit/1763a042a1eb056465abdb7a3a6323c45791f3fd))


### Bug Fixes

* **api:** add GET /categories/:id/icon serve route; store relative path in DB, return serve URL to clients ([39d4f68](https://github.com/c0dewhacker/Roomer/commit/39d4f688609649d214236a521dcd343f68eab1ad))
* category icons on floor plan canvas (booking + editor) ([45db2f1](https://github.com/c0dewhacker/Roomer/commit/45db2f173ca563cabc741b6d31b29044a80cd740))
* **security:** break taint chain at render site for all iconUrl img srcs ([6d5ccb1](https://github.com/c0dewhacker/Roomer/commit/6d5ccb1d88bcfab6201ca3f519de907822859438))
* **security:** sanitize iconPreview URL before img src assignment ([32ed4e3](https://github.com/c0dewhacker/Roomer/commit/32ed4e33587764ab997373bb8c8db558e70dcc5a))
* **security:** suppress false-positive lgtm[js/xss-through-dom] on img src ([70535e0](https://github.com/c0dewhacker/Roomer/commit/70535e0605e2b9a26347415118bb29b7d6586d5c))

## [0.3.10](https://github.com/c0dewhacker/Roomer/compare/v0.3.9...v0.3.10) (2026-05-02)


### Features

* add recurring frequency (daily/weekly/monthly) to recurring bookings ([7b2ea7f](https://github.com/c0dewhacker/Roomer/commit/7b2ea7fdfc83bd0f09a934347cd79dbd3a78e088))
* **api:** add migration for recurring booking rules table ([5ac8d40](https://github.com/c0dewhacker/Roomer/commit/5ac8d4038bf244ef98b03ebbe9e339661c878ad1))
* **api:** extend building admin role to floors, leases, analytics and bookings ([454b8c3](https://github.com/c0dewhacker/Roomer/commit/454b8c304b5c6f79b8bee19d57566e207fbc431d))
* building admin role ([#73](https://github.com/c0dewhacker/Roomer/issues/73)) ([9645eba](https://github.com/c0dewhacker/Roomer/commit/9645ebae76b89851c32bd7bb5803aa74ba5c8658))
* **notifications:** booking reminders ([#77](https://github.com/c0dewhacker/Roomer/issues/77)) ([e25ef3b](https://github.com/c0dewhacker/Roomer/commit/e25ef3b7dbbe814657a72ce72edc3a6ab00fe1ad))
* **notifications:** implement booking reminders ([#77](https://github.com/c0dewhacker/Roomer/issues/77)) ([6aea378](https://github.com/c0dewhacker/Roomer/commit/6aea3787fe0a4e81cf0490599cc9da1ab0ac3698))
* recurring bookings ([#67](https://github.com/c0dewhacker/Roomer/issues/67)) ([db40217](https://github.com/c0dewhacker/Roomer/commit/db402178e0c237d57ccee63c6745120438254e44))
* recurring bookings with daily/weekly/monthly frequency ([d353703](https://github.com/c0dewhacker/Roomer/commit/d3537032c58ceafe356d868dd57305e91ae13c4e))
* **web:** add building admin nav section with managed buildings ([4cbdb95](https://github.com/c0dewhacker/Roomer/commit/4cbdb9598540c3ced7648ee66b5ace021eb531c1))
* **web:** add recurring bookings UI to bookings page ([064ad78](https://github.com/c0dewhacker/Roomer/commit/064ad78ee237da4483871c5b32b42ef68c5c8001))


### Bug Fixes

* **api:** register Subscriptions and Recurring Bookings Swagger tags ([3219fde](https://github.com/c0dewhacker/Roomer/commit/3219fde73b9cea83e7f1d4ed3cf89c6b46c39eeb))
* **api:** suppress CodeQL false positive on leases document delete route ([765e544](https://github.com/c0dewhacker/Roomer/commit/765e544dbd446798d91f00b9626142adaa6c333d))
* **seed:** only log generated admin password on first creation ([e46c466](https://github.com/c0dewhacker/Roomer/commit/e46c466b6023303ed66c2f9603aed69ec6c39f61))
* **seed:** only log generated admin password on first creation ([b75e92d](https://github.com/c0dewhacker/Roomer/commit/b75e92dc62491ea845da7dbf2ec5913d4130cb75))

## [0.3.9](https://github.com/c0dewhacker/Roomer/compare/v0.3.8...v0.3.9) (2026-04-29)


### Bug Fixes

* **sidebar:** remove duplicate brand header, reorder buildings above admin, polish styles ([79e17a6](https://github.com/c0dewhacker/Roomer/commit/79e17a6cb25ea391badd81ceddacca6e87820c46))
* **sidebar:** remove duplicate brand, reorder buildings, polish styles ([684772e](https://github.com/c0dewhacker/Roomer/commit/684772e99cc3e3c73ab4983f98e7f76ea2b48f67))

## [0.3.8](https://github.com/c0dewhacker/Roomer/compare/v0.3.7...v0.3.8) (2026-04-29)


### Features

* adapt DXF floor plan stroke colour for dark/light mode ([2f91641](https://github.com/c0dewhacker/Roomer/commit/2f91641e2aa99df03e3a40e9f8fc9d729cefa418))
* **api:** add navStyle field to branding schema ([7019f04](https://github.com/c0dewhacker/Roomer/commit/7019f0486781d537c661deb9b74757ff28442df8))
* configurable navigation styles with draggable floating island ([d51c9fc](https://github.com/c0dewhacker/Roomer/commit/d51c9fcc6f4e6c3b25a915027f9c68f83b7bed49))
* DXF floor plan stroke colour adapts to dark/light mode ([4819c91](https://github.com/c0dewhacker/Roomer/commit/4819c9197f1ff9c34a91576b2ba5591e3fa66379))
* **web:** add nav style picker to admin branding settings ([5b7febe](https://github.com/c0dewhacker/Roomer/commit/5b7febe5869b98c752c615c3d9de0c6eb0dbc8f0))
* **web:** implement four navigation style components ([668f0df](https://github.com/c0dewhacker/Roomer/commit/668f0df318b0a54b705012bc4fb2a8391ce72cc4))
* **web:** switch layout based on branding navStyle ([6b10979](https://github.com/c0dewhacker/Roomer/commit/6b10979b262e11531becaa219a62eb261c924184))


### Bug Fixes

* canvas background + simplify stroke param to plain 6-char hex ([a386393](https://github.com/c0dewhacker/Roomer/commit/a386393af542531f810321e92c628126024f6601))
* **helm:** point web init container at /health/ready instead of /health ([0b0be74](https://github.com/c0dewhacker/Roomer/commit/0b0be74867d0e9b8a2b0a520783c36028179bd81))

## [0.3.7](https://github.com/c0dewhacker/Roomer/compare/v0.3.6...v0.3.7) (2026-04-28)


### Features

* auto-complete past bookings via pg-boss cron job ([abcf591](https://github.com/c0dewhacker/Roomer/commit/abcf591904213d0630988dce4d973a10dbdea800))
* auto-complete past bookings via pg-boss cron job ([adb6686](https://github.com/c0dewhacker/Roomer/commit/adb668698cc4fa22387c0a05000ec4122b492899))
* production observability — /metrics, health probes, x-request-id ([4fdc068](https://github.com/c0dewhacker/Roomer/commit/4fdc06874572b3adcf9959f5ee540cd9b32a7b6d))
* production observability — /metrics, improved health checks, x-request-id ([962e846](https://github.com/c0dewhacker/Roomer/commit/962e84694a59afe0a5a79d85cb0d2e3bed5f1d17))

## [0.3.6](https://github.com/c0dewhacker/Roomer/compare/v0.3.5...v0.3.6) (2026-04-28)


### Bug Fixes

* resolve all open CodeQL security alerts ([714493c](https://github.com/c0dewhacker/Roomer/commit/714493c9ea267f4ea8d3c5b49ab083fbfefed748))
* resolve all open CodeQL security alerts ([284becb](https://github.com/c0dewhacker/Roomer/commit/284becb4388dba4a2cc7941b388ac454d08f6643))
* resolve remaining CodeQL incomplete-sanitization alert in stripHtmlToText ([4198a44](https://github.com/c0dewhacker/Roomer/commit/4198a4485539cb959ffdeb4e7564382ed3409358))
* strip angle brackets as single characters to resolve CodeQL incomplete-sanitization alert ([1d99f8c](https://github.com/c0dewhacker/Roomer/commit/1d99f8c7defbfb3068a28d8da8cd38f663911d21))
* use stray-bracket elimination to satisfy CodeQL incomplete-sanitization check ([aaa6cce](https://github.com/c0dewhacker/Roomer/commit/aaa6ccee79bf6f5cb918e649c93e4fa98fc4876f))

## [0.3.5](https://github.com/c0dewhacker/Roomer/compare/v0.3.4...v0.3.5) (2026-04-27)


### Features

* AES-256-GCM encryption at rest for AuthConfig secrets ([#94](https://github.com/c0dewhacker/Roomer/issues/94)) ([8d6451e](https://github.com/c0dewhacker/Roomer/commit/8d6451ea3a779e581553595854e08960e9f469ea))
* ROOMER_ env namespace + AES-256-GCM encryption at rest ([0d7f019](https://github.com/c0dewhacker/Roomer/commit/0d7f0197b4941790042bded418ba35b62975dafa))
* ROOMER_ env namespace with backward-compatible fallback ([#93](https://github.com/c0dewhacker/Roomer/issues/93)) ([158324c](https://github.com/c0dewhacker/Roomer/commit/158324c1cda92566279fbbff88948d6cb2ed8e56))

## [0.3.4](https://github.com/c0dewhacker/Roomer/compare/v0.3.3...v0.3.4) (2026-04-27)


### Features

* **chart:** default image tag to latest with Always pull policy ([31fe8c3](https://github.com/c0dewhacker/Roomer/commit/31fe8c329fc3393445c48f1e72f4e55ae1120b1d))
* **chart:** Helm chart improvements from cluster testing ([bdb1202](https://github.com/c0dewhacker/Roomer/commit/bdb1202124342cf3d9557c123368f00455ac56ab))

## [0.3.3](https://github.com/c0dewhacker/Roomer/compare/v0.3.2...v0.3.3) (2026-04-27)


### Features

* **chart:** add Helm chart for Kubernetes deployment ([39b58fd](https://github.com/c0dewhacker/Roomer/commit/39b58fd0dd8a9efd6e56509efd03efe077680153))
* **chart:** add Helm chart for Kubernetes deployment ([64366f6](https://github.com/c0dewhacker/Roomer/commit/64366f66a0bb37ba4f370aa2f6971c4caf32a458)), closes [#92](https://github.com/c0dewhacker/Roomer/issues/92)
* **chart:** add init containers for dependency readiness ([8bb278e](https://github.com/c0dewhacker/Roomer/commit/8bb278e42d286fd42fa19db8eefb6c41b7d5f6b4))
* **chart:** enable bundled PostgreSQL 18 by default ([0582d28](https://github.com/c0dewhacker/Roomer/commit/0582d2876c7b908aa99e03fcfb2dfb617c63f9d0))
* **chart:** support individual db components as alternative to databaseUrl ([5fbaee4](https://github.com/c0dewhacker/Roomer/commit/5fbaee4e6dd5965ea62c68842248ea283c3cc0ac))

## [0.3.2](https://github.com/c0dewhacker/Roomer/compare/v0.3.1...v0.3.2) (2026-04-27)


### Bug Fixes

* **api:** silence TS6.0 moduleResolution deprecation error ([5c2eaf3](https://github.com/c0dewhacker/Roomer/commit/5c2eaf37a3bbe5e843dd26354fe14351d04d4731))
* **api:** silence TS6.0 moduleResolution=node10 deprecation error ([086f5cd](https://github.com/c0dewhacker/Roomer/commit/086f5cdca2fbf44d936756db6067a28db8ee858d)), closes [#22](https://github.com/c0dewhacker/Roomer/issues/22)

## [0.3.1](https://github.com/c0dewhacker/Roomer/compare/v0.3.0...v0.3.1) (2026-04-27)


### Bug Fixes

* **ci:** add least-privilege permissions to GitHub Actions workflows ([fc7bcb9](https://github.com/c0dewhacker/Roomer/commit/fc7bcb9010639aea9e5db705f13c18277cb89c9b))
* **deps:** upgrade @xmldom/xmldom to ^0.9.7 via pnpm override ([2a1636b](https://github.com/c0dewhacker/Roomer/commit/2a1636b9e2a258ed5e6f8e6051621491a3cacb85))
* **security:** add explicit per-route rate limits to auth and floor-plan endpoints ([aefe1b7](https://github.com/c0dewhacker/Roomer/commit/aefe1b77037c4e9717c4d7a89bc22cb790d313ee))
* **security:** harden lease document endpoints ([cabc68e](https://github.com/c0dewhacker/Roomer/commit/cabc68ed05c258f32fa591884e68ac3e2f60472a))
* **security:** remove incomplete HTML entity decoding from stripHtmlToText ([b5cf776](https://github.com/c0dewhacker/Roomer/commit/b5cf77667a41cc4ce27468be249692324e392b49))
* **security:** replace backtracking-prone regexes in SCIM handlers ([d1fd0a8](https://github.com/c0dewhacker/Roomer/commit/d1fd0a8c2c5c21e8ddff3c724de2eae053b463d8))
* **security:** resolve all Dependabot and code scanning alerts ([542d6f5](https://github.com/c0dewhacker/Roomer/commit/542d6f558e67a732eaaf4946c56b5317391ef85d))

## [0.3.0](https://github.com/c0dewhacker/Roomer/compare/v0.2.12...v0.3.0) (2026-04-26)


### Bug Fixes

* **docker:** upgrade base images to node:24-alpine and pin pnpm@10.30.1 ([72dff5c](https://github.com/c0dewhacker/Roomer/commit/72dff5c48a41fb9583690728042f1857b20399c9))
* upgrade fastify from v4 to v5 ([6a98854](https://github.com/c0dewhacker/Roomer/commit/6a98854798d9da8de4a5baa85675d198081c15b2))
* upgrade openid-client from v4 to v6 ([2f23d4f](https://github.com/c0dewhacker/Roomer/commit/2f23d4fa373c0bfd7455f55a982dfc714de48b3e))
* upgrade pg-boss from v10 to v12 ([26781c3](https://github.com/c0dewhacker/Roomer/commit/26781c3808a52e7048013d5d7c2fa9ed8af1df2c))
* upgrade react-router-dom from v6 to v7 ([8d1d45d](https://github.com/c0dewhacker/Roomer/commit/8d1d45d0059f364c6b70154376dd94a177b17e07))
* upgrade tailwindcss from v3 to v4 ([520a2df](https://github.com/c0dewhacker/Roomer/commit/520a2df4e477bb55356cb30178d567800a0a6c22))
* upgrade typescript from v5 to v6 ([08194de](https://github.com/c0dewhacker/Roomer/commit/08194dea0ebf414724833476c87fdaa4d13f0b67))


### Miscellaneous

* **deps:** bump the dependencies group with 47 updates ([03cdcf5](https://github.com/c0dewhacker/Roomer/commit/03cdcf54b3da289fbd214ac63f75b37822ee7b89))

## [0.2.12](https://github.com/c0dewhacker/Roomer/compare/v0.2.11...v0.2.12) (2026-04-25)


### Bug Fixes

* add missing Assets category swagger tag ([bbffc4c](https://github.com/c0dewhacker/Roomer/commit/bbffc4cfae2df59e5b98e04bb46d244ab557f9e9))
* add missing Assets category swagger tag ([5080247](https://github.com/c0dewhacker/Roomer/commit/50802475dca09fc987f96b55ec4ec044205e6b97))

## [0.2.11](https://github.com/c0dewhacker/Roomer/compare/v0.2.10...v0.2.11) (2026-04-25)


### Features

* add email template customisation settingsAdmin page. Release-As: 0.3.0 ([604b2df](https://github.com/c0dewhacker/Roomer/commit/604b2df1b392e77de694b309f934e581a2e4175c))


### Bug Fixes

* fix sessions table not being in prisma schema. remove table creation and check from server startup. ([7cb146e](https://github.com/c0dewhacker/Roomer/commit/7cb146e25870bb80b99ee3edc2bb6154eb9fbca1))

## [0.2.10](https://github.com/c0dewhacker/Roomer/compare/v0.2.9...v0.2.10) (2026-04-25)


### Bug Fixes

* address all security and code quality audit findings ([78394f4](https://github.com/c0dewhacker/Roomer/commit/78394f4489e97d3661c2ddb8a084fb49f8375e84))
* fix dateFormat hardcoded values on bookings modal. ([4822a3d](https://github.com/c0dewhacker/Roomer/commit/4822a3d8b2eb18966a5df30154e56efeec413268))
* **security:** key global rate limiter by auth token, falling back to IP ([06d2fcc](https://github.com/c0dewhacker/Roomer/commit/06d2fccb3b10d0f343e979e223de39636cfdab32))
* **security:** lock SAML signing flags in production and replace GlobalRole string literals ([5f92391](https://github.com/c0dewhacker/Roomer/commit/5f9239146d5317c7d13f1eaab9ea7d369ef6f258))
* **validation:** replace raw query-param casts with Zod validation ([60c10e5](https://github.com/c0dewhacker/Roomer/commit/60c10e5b71b819c16b0f2f69e842a67c1d08cbaa))

## [0.2.9](https://github.com/c0dewhacker/Roomer/compare/v0.2.8...v0.2.9) (2026-04-25)


### Bug Fixes

* **ui:** prevent date format refetch on window focus and cache eviction ([8500074](https://github.com/c0dewhacker/Roomer/commit/850007452570693d850280c53c15463cb83f94de))
* **ui:** prevent date format refetch on window focus and cache eviction ([e9d17c2](https://github.com/c0dewhacker/Roomer/commit/e9d17c20fa5e3196e219aaf3d8338c51fb4b6166))

## [0.2.8](https://github.com/c0dewhacker/Roomer/compare/v0.2.7...v0.2.8) (2026-04-25)


### Performance Improvements

* cache token blocklist negative results and parallelize floor manager check ([ec4193f](https://github.com/c0dewhacker/Roomer/commit/ec4193fc4b2ef0bd31f74ed487abae22815f0b50))

## [0.2.7](https://github.com/c0dewhacker/Roomer/compare/v0.2.6...v0.2.7) (2026-04-25)


### Bug Fixes

* **validation:** add Zod validation for building body params and sanitize lease filename ([2d64338](https://github.com/c0dewhacker/Roomer/commit/2d643382cb9e0568c6e5e39d7c81aad6ae9f0323))

## [0.2.6](https://github.com/c0dewhacker/Roomer/compare/v0.2.5...v0.2.6) (2026-04-25)


### Bug Fixes

* **auth:** add missing group access checks on subscriptions, queue, and booking patch ([c593a7c](https://github.com/c0dewhacker/Roomer/commit/c593a7c5725cf0e553c09b9c0b98671b55831384))

## [0.2.5](https://github.com/c0dewhacker/Roomer/compare/v0.2.4...v0.2.5) (2026-04-25)


### Bug Fixes

* **ops:** use structured logger for post-startup messages ([241b109](https://github.com/c0dewhacker/Roomer/commit/241b109c099a496ed8a7265f516730a840d3fdde))
* **ops:** use structured logger for post-startup messages ([f1335df](https://github.com/c0dewhacker/Roomer/commit/f1335dfc4736eda49d38ef9bc38f5c90bdea318d))
* **security:** add 1-hour TTL to OIDC discovery client cache ([a7cc528](https://github.com/c0dewhacker/Roomer/commit/a7cc528cb4f213ccd002a723e197f1a2fe5e40ae))
* **security:** remove SHA-1 from allowed SAML signature algorithms ([aba36e5](https://github.com/c0dewhacker/Roomer/commit/aba36e595fde9dad797ff2367e773d2f9bfbc658))
* **security:** use constant-time comparison for SCIM bearer token ([72ae062](https://github.com/c0dewhacker/Roomer/commit/72ae0620ededf2bebdb782c9535fa7348d0cb9ba))
* **security:** use CSPRNG for upload filename entropy ([3dae38b](https://github.com/c0dewhacker/Roomer/commit/3dae38bba9a8024d6f5c6c7b08f94b42c1636bab))

## [0.2.4](https://github.com/c0dewhacker/Roomer/compare/v0.2.3...v0.2.4) (2026-04-24)


### Features

* Update dateFormat across entire app. make it configurable in settings. ([abb53d4](https://github.com/c0dewhacker/Roomer/commit/abb53d4d10a1cc97f84b8023b1deb161842853cf))

## [0.2.3](https://github.com/c0dewhacker/Roomer/compare/v0.2.2...v0.2.3) (2026-04-24)


### Features

* implemented floor subscriptions ([c8560b6](https://github.com/c0dewhacker/Roomer/commit/c8560b6c74eef419ada9d5ffc5838b73b336ae88))


### Bug Fixes

* queuing mechanism and ensure UI matches.  Add setting QueueClaimWindowExpiration to expire queued bookings without confirmation. ([a86546e](https://github.com/c0dewhacker/Roomer/commit/a86546efeb53d7dae92e324431cfe199120c5680))

## [0.2.2](https://github.com/c0dewhacker/Roomer/compare/v0.2.1...v0.2.2) (2026-04-22)


### Features

* implement bulk assignment feature and clear floor assignment fe… ([ac15b32](https://github.com/c0dewhacker/Roomer/commit/ac15b328061c305ce95a07143f2590b7c0284325))
* implement bulk assignment feature and clear floor assignment feature. ([7487c89](https://github.com/c0dewhacker/Roomer/commit/7487c89b264bc9c4038acf4b128dbd446d78d511))

## [0.2.1](https://github.com/c0dewhacker/Roomer/compare/v0.2.0...v0.2.1) (2026-04-22)


### Features

* add idp provider options and defaults to UI and Settings API & UI. ([e1dcc81](https://github.com/c0dewhacker/Roomer/commit/e1dcc8136e68685914a7a54868cf9fd7e1253404))
* add idp provider options and defaults to UI and Settings API & UI. ([1f5e5f5](https://github.com/c0dewhacker/Roomer/commit/1f5e5f5923e344b465008783b638017d3a5c4dca))

## [0.2.0](https://github.com/c0dewhacker/Roomer/compare/v0.1.11...v0.2.0) (2026-04-22)


### Miscellaneous

* security audit and fixes. ([1b47bf2](https://github.com/c0dewhacker/Roomer/commit/1b47bf2a2c270adfd8a367327bd7d9fe8c48661d))
* security audit and fixes. ([ebb000c](https://github.com/c0dewhacker/Roomer/commit/ebb000ca2549c4f0957c40d536ffbcff0bd86aeb))

## [0.1.11](https://github.com/c0dewhacker/Roomer/compare/v0.1.10...v0.1.11) (2026-04-19)


### Features

* add scim provisioning and LDAP syncing ([ccb6e53](https://github.com/c0dewhacker/Roomer/commit/ccb6e5316f310cf68da195222c7939ac5be9d4cc))
* add scim provisioning. ([3b4beb8](https://github.com/c0dewhacker/Roomer/commit/3b4beb8dd5aa76d6e79222184d4503b012c2ff8b))

## [0.1.10](https://github.com/c0dewhacker/Roomer/compare/v0.1.9...v0.1.10) (2026-04-19)


### Bug Fixes

* fix my bookings page. add "Today" badge to distinguish todays bo… ([0812180](https://github.com/c0dewhacker/Roomer/commit/0812180761560e44d0008ad48fd439047228419a))
* fix my bookings page. add "Today" badge to distinguish todays bookings ([8ffdb74](https://github.com/c0dewhacker/Roomer/commit/8ffdb749014eaaabb6e02b08549abe4b782213f0))

## [0.1.9](https://github.com/c0dewhacker/Roomer/compare/v0.1.8...v0.1.9) (2026-04-18)


### Features

* Add BUILDING_ADMIN functionality ([e95b77b](https://github.com/c0dewhacker/Roomer/commit/e95b77ba1ae6dfc82fa8163998df473b3bf15afe))
* Add BUILDING_ADMIN functionality ([cb15edd](https://github.com/c0dewhacker/Roomer/commit/cb15edd9806e2c133c5bbf90e6b7e98ec1219543))

## [0.1.8](https://github.com/c0dewhacker/Roomer/compare/v0.1.7...v0.1.8) (2026-04-17)


### Bug Fixes

* update floor plan manager doco ([4a15fd3](https://github.com/c0dewhacker/Roomer/commit/4a15fd34808b259ecef63cbb3abcdcfb64c301f4))
* update floor plan manager doco ([7060236](https://github.com/c0dewhacker/Roomer/commit/7060236ddfa677124a76b58fb0a5546980dfcfa7))

## [0.1.7](https://github.com/c0dewhacker/Roomer/compare/v0.1.6...v0.1.7) (2026-04-17)


### Bug Fixes

* fix pdfworker issues and floor canvas panning ([8bcf47f](https://github.com/c0dewhacker/Roomer/commit/8bcf47fc63c93221d1bf4b1ba4dcd1d3bfe8898d))
* fix pdfworker issues and floor canvas panning ([5697081](https://github.com/c0dewhacker/Roomer/commit/569708125ee472789aeb02f7ade05ed575104971))

## [0.1.6](https://github.com/c0dewhacker/Roomer/compare/v0.1.5...v0.1.6) (2026-04-16)


### Bug Fixes

* fix release-please semver naming ([9f1b553](https://github.com/c0dewhacker/Roomer/commit/9f1b553fc967b8c1b3376a4c119064392c0461b6))
* fix release-please semver naming ([1ce9a6d](https://github.com/c0dewhacker/Roomer/commit/1ce9a6d9a7d48e6a1ecbcd805ca971efc3acab6a))

## [0.1.5](https://github.com/c0dewhacker/Roomer/compare/v0.1.4...v0.1.5) (2026-04-16)


### Bug Fixes

* fix release-please semver naming ([0a8dc14](https://github.com/c0dewhacker/Roomer/commit/0a8dc14e7867d48717a4068017e821509d2daef5))
* fix release-please semver naming ([4deb83a](https://github.com/c0dewhacker/Roomer/commit/4deb83a047ffb0a9fbbb43c9149fff26a41cc3c5))

## [0.1.4](https://github.com/c0dewhacker/Roomer/compare/v0.1.3...v0.1.4) (2026-04-16)


### Features

* release / github details. ([02b9cbd](https://github.com/c0dewhacker/Roomer/commit/02b9cbd31eb19ba8168e05b868d0ba842091bda5))


### Bug Fixes

* Categorise API ([08d0834](https://github.com/c0dewhacker/Roomer/commit/08d0834957e453ef403235db46392091a0e15c84))
* Categorise API ([0a050d6](https://github.com/c0dewhacker/Roomer/commit/0a050d60b26c976d88bb4bf8ed366744594aecf4))
* fix release workflow. ([4b7aa6f](https://github.com/c0dewhacker/Roomer/commit/4b7aa6f8e5b722acd180651346ff069f08a7f997))
* fix release-please semver naming ([c1d9352](https://github.com/c0dewhacker/Roomer/commit/c1d935227d77862e4d27569958dfe55d4b3320e0))
* fix release-please semver naming ([218591c](https://github.com/c0dewhacker/Roomer/commit/218591cac222d747774db3f19bb881e88291c19b))
* include build and dockerhub image compose files ([03b86d2](https://github.com/c0dewhacker/Roomer/commit/03b86d2b98e57c4a1507616046c4ae9ac4634578))
* release / github details. ([14989e3](https://github.com/c0dewhacker/Roomer/commit/14989e303eae9950f174841e2a5b133b5cfdcbea))

## [0.1.3](https://github.com/c0dewhacker/Roomer/compare/roomer-v0.1.2...roomer-v0.1.3) (2026-04-16)


### Bug Fixes

* fix release workflow. ([4b7aa6f](https://github.com/c0dewhacker/Roomer/commit/4b7aa6f8e5b722acd180651346ff069f08a7f997))

## [0.1.2](https://github.com/c0dewhacker/Roomer/compare/roomer-v0.1.1...roomer-v0.1.2) (2026-04-16)


### Bug Fixes

* Categorise API ([08d0834](https://github.com/c0dewhacker/Roomer/commit/08d0834957e453ef403235db46392091a0e15c84))
* Categorise API ([0a050d6](https://github.com/c0dewhacker/Roomer/commit/0a050d60b26c976d88bb4bf8ed366744594aecf4))

## [0.1.1](https://github.com/c0dewhacker/Roomer/compare/roomer-v0.1.0...roomer-v0.1.1) (2026-04-16)


### Features

* release / github details. ([02b9cbd](https://github.com/c0dewhacker/Roomer/commit/02b9cbd31eb19ba8168e05b868d0ba842091bda5))


### Bug Fixes

* release / github details. ([14989e3](https://github.com/c0dewhacker/Roomer/commit/14989e303eae9950f174841e2a5b133b5cfdcbea))
