ALTER TABLE "Booking" DROP CONSTRAINT "booking_no_overlap";
ALTER TABLE "Booking"
  ADD CONSTRAINT "booking_no_overlap"
  EXCLUDE USING gist (
    "assetId" WITH =,
    tsrange("startsAt", "endsAt") WITH &&
  ) WHERE (status IN ('CONFIRMED', 'PENDING_APPROVAL', 'BALLOT_OFFERED'));
