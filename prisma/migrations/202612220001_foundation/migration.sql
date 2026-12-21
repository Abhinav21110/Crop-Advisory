-- Infrastructure smoke-test table only. Domain/account tables arrive later.
CREATE TABLE "scaffold_checks" (
    "id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "scaffold_checks_pkey" PRIMARY KEY ("id")
);
