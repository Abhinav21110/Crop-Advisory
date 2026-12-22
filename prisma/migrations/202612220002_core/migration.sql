-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "email" TEXT,
    "name" TEXT,
    "email_verified" TIMESTAMP(3),
    "is_guest" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accounts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_account_id" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,

    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "session_token" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_tokens" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL
);

-- CreateTable
CREATE TABLE "guest_owners" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guest_owners_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_codes" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_rate_limits" (
    "key" TEXT NOT NULL,
    "window_start" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "auth_rate_limits_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "fields" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "crop" VARCHAR(100),
    "area_hectares" DECIMAL(10,3),
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "location_label" TEXT,
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "fields_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seasons" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "field_id" UUID NOT NULL,
    "crop" VARCHAR(100) NOT NULL,
    "sowing_date" DATE,
    "status" VARCHAR(16) NOT NULL DEFAULT 'active',
    "closed_at" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "seasons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "observations" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "field_id" UUID NOT NULL,
    "season_id" UUID,
    "observed_at" TIMESTAMP(3) NOT NULL,
    "note" VARCHAR(2000),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "observations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "concerns" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "field_id" UUID NOT NULL,
    "season_id" UUID,
    "title" VARCHAR(160) NOT NULL,
    "status" VARCHAR(24) NOT NULL DEFAULT 'open',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "concerns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tasks" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "field_id" UUID NOT NULL,
    "season_id" UUID,
    "concern_id" UUID,
    "title" VARCHAR(160) NOT NULL,
    "due_date" DATE,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "completed_at" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "timeline_entries" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "field_id" UUID NOT NULL,
    "concern_id" UUID,
    "kind" VARCHAR(40) NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "timeline_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_assets" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "observation_id" UUID,
    "storage_key" TEXT NOT NULL,
    "status" VARCHAR(16) NOT NULL DEFAULT 'pending',
    "expires_at" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "content_type" VARCHAR(100) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "accounts_user_id_idx" ON "accounts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_provider_provider_account_id_key" ON "accounts"("provider", "provider_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_session_token_key" ON "sessions"("session_token");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_token_key" ON "verification_tokens"("token");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_identifier_token_key" ON "verification_tokens"("identifier", "token");

-- CreateIndex
CREATE UNIQUE INDEX "guest_owners_user_id_key" ON "guest_owners"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "guest_owners_token_hash_key" ON "guest_owners"("token_hash");

-- CreateIndex
CREATE INDEX "verification_codes_email_created_at_idx" ON "verification_codes"("email", "created_at");

-- CreateIndex
CREATE INDEX "fields_owner_id_deleted_at_updated_at_idx" ON "fields"("owner_id", "deleted_at", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "fields_owner_id_id_key" ON "fields"("owner_id", "id");

-- CreateIndex
CREATE INDEX "seasons_owner_id_field_id_deleted_at_idx" ON "seasons"("owner_id", "field_id", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "seasons_owner_id_id_key" ON "seasons"("owner_id", "id");

-- CreateIndex
CREATE INDEX "observations_owner_id_field_id_observed_at_idx" ON "observations"("owner_id", "field_id", "observed_at");

-- CreateIndex
CREATE UNIQUE INDEX "observations_owner_id_id_key" ON "observations"("owner_id", "id");

-- CreateIndex
CREATE INDEX "concerns_owner_id_field_id_status_idx" ON "concerns"("owner_id", "field_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "concerns_owner_id_id_key" ON "concerns"("owner_id", "id");

-- CreateIndex
CREATE INDEX "tasks_owner_id_due_date_completed_at_idx" ON "tasks"("owner_id", "due_date", "completed_at");

-- CreateIndex
CREATE UNIQUE INDEX "tasks_owner_id_id_key" ON "tasks"("owner_id", "id");

-- CreateIndex
CREATE INDEX "timeline_entries_owner_id_field_id_created_at_idx" ON "timeline_entries"("owner_id", "field_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "timeline_entries_owner_id_id_key" ON "timeline_entries"("owner_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_storage_key_key" ON "media_assets"("storage_key");

-- CreateIndex
CREATE INDEX "media_assets_owner_id_deleted_at_idx" ON "media_assets"("owner_id", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_owner_id_id_key" ON "media_assets"("owner_id", "id");

-- AddForeignKey
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guest_owners" ADD CONSTRAINT "guest_owners_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fields" ADD CONSTRAINT "fields_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_field_id_fkey" FOREIGN KEY ("field_id") REFERENCES "fields"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "observations" ADD CONSTRAINT "observations_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "observations" ADD CONSTRAINT "observations_field_id_fkey" FOREIGN KEY ("field_id") REFERENCES "fields"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "observations" ADD CONSTRAINT "observations_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "concerns" ADD CONSTRAINT "concerns_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "concerns" ADD CONSTRAINT "concerns_field_id_fkey" FOREIGN KEY ("field_id") REFERENCES "fields"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "concerns" ADD CONSTRAINT "concerns_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_field_id_fkey" FOREIGN KEY ("field_id") REFERENCES "fields"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "seasons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_concern_id_fkey" FOREIGN KEY ("concern_id") REFERENCES "concerns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timeline_entries" ADD CONSTRAINT "timeline_entries_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timeline_entries" ADD CONSTRAINT "timeline_entries_field_id_fkey" FOREIGN KEY ("field_id") REFERENCES "fields"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "timeline_entries" ADD CONSTRAINT "timeline_entries_concern_id_fkey" FOREIGN KEY ("concern_id") REFERENCES "concerns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_observation_id_fkey" FOREIGN KEY ("observation_id") REFERENCES "observations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Domain invariants are enforced independently of request validation.
CREATE UNIQUE INDEX seasons_one_active_per_field ON seasons(field_id) WHERE status = 'active' AND deleted_at IS NULL;
ALTER TABLE fields ADD CONSTRAINT fields_positive_version CHECK (version > 0);
ALTER TABLE seasons ADD CONSTRAINT seasons_positive_version CHECK (version > 0);
ALTER TABLE observations ADD CONSTRAINT observations_positive_version CHECK (version > 0);
ALTER TABLE concerns ADD CONSTRAINT concerns_positive_version CHECK (version > 0);
ALTER TABLE tasks ADD CONSTRAINT tasks_positive_version CHECK (version > 0);
ALTER TABLE media_assets ADD CONSTRAINT media_assets_positive_version CHECK (version > 0);
ALTER TABLE seasons ADD CONSTRAINT seasons_status CHECK (status IN ('active', 'closed'));
ALTER TABLE concerns ADD CONSTRAINT concerns_status CHECK (status IN ('open', 'monitoring', 'treated', 'resolved'));
ALTER TABLE media_assets ADD CONSTRAINT media_status CHECK (status IN ('pending', 'ready'));
ALTER TABLE media_assets ADD CONSTRAINT media_size CHECK (size_bytes > 0 AND size_bytes <= 8388608);
ALTER TABLE seasons ADD CONSTRAINT seasons_owner_field_id UNIQUE(owner_id,field_id,id);
ALTER TABLE concerns ADD CONSTRAINT concerns_owner_field_id UNIQUE(owner_id,field_id,id);
ALTER TABLE seasons ADD CONSTRAINT seasons_owned_field FOREIGN KEY (owner_id,field_id) REFERENCES fields(owner_id,id) DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE observations ADD CONSTRAINT observations_owned_field FOREIGN KEY (owner_id,field_id) REFERENCES fields(owner_id,id) DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE concerns ADD CONSTRAINT concerns_owned_field FOREIGN KEY (owner_id,field_id) REFERENCES fields(owner_id,id) DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE tasks ADD CONSTRAINT tasks_owned_field FOREIGN KEY (owner_id,field_id) REFERENCES fields(owner_id,id) DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE timeline_entries ADD CONSTRAINT timeline_entries_owned_field FOREIGN KEY (owner_id,field_id) REFERENCES fields(owner_id,id) DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE observations ADD CONSTRAINT observations_owned_season FOREIGN KEY (owner_id,field_id,season_id) REFERENCES seasons(owner_id,field_id,id) DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE concerns ADD CONSTRAINT concerns_owned_season FOREIGN KEY (owner_id,field_id,season_id) REFERENCES seasons(owner_id,field_id,id) DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE tasks ADD CONSTRAINT tasks_owned_season FOREIGN KEY (owner_id,field_id,season_id) REFERENCES seasons(owner_id,field_id,id) DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE tasks ADD CONSTRAINT tasks_owned_concern FOREIGN KEY (owner_id,field_id,concern_id) REFERENCES concerns(owner_id,field_id,id) DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE timeline_entries ADD CONSTRAINT timeline_entries_owned_concern FOREIGN KEY (owner_id,field_id,concern_id) REFERENCES concerns(owner_id,field_id,id) DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE media_assets ADD CONSTRAINT media_owned_observation FOREIGN KEY(owner_id,observation_id) REFERENCES observations(owner_id,id) DEFERRABLE INITIALLY IMMEDIATE;
