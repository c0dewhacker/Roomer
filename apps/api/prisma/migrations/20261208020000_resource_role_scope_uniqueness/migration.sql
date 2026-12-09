-- The existing four-column unique index does not protect rows with NULL in
-- one scope column. Retain the oldest grant where legacy duplicates exist.
DELETE FROM "UserResourceRole" role
USING (
  SELECT id, row_number() OVER (
    PARTITION BY "userId", "scopeType", "buildingId", "floorId"
    ORDER BY CASE WHEN source = 'MANUAL' THEN 0 ELSE 1 END, "createdAt", id
  ) AS position
  FROM "UserResourceRole"
) duplicates
WHERE role.id = duplicates.id AND duplicates.position > 1;

CREATE UNIQUE INDEX "UserResourceRole_building_unique"
  ON "UserResourceRole"("userId", "buildingId")
  WHERE "scopeType" = 'BUILDING' AND "buildingId" IS NOT NULL;

CREATE UNIQUE INDEX "UserResourceRole_floor_unique"
  ON "UserResourceRole"("userId", "floorId")
  WHERE "scopeType" = 'FLOOR' AND "floorId" IS NOT NULL;
