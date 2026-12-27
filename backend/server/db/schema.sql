-- Vacuum in the Void : PostgreSQL schema (11 tables, 3NF)
-- Safe to run more than once (IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS users (
  user_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username        VARCHAR(50)  NOT NULL UNIQUE,
  email           VARCHAR(100) NOT NULL UNIQUE,
  password_hash   VARCHAR(255) NOT NULL,
  role            VARCHAR(20)  NOT NULL DEFAULT 'student'
                  CHECK (role IN ('student','instructor','admin')),
  timezone_offset INTEGER      NOT NULL DEFAULT 0,
  unlocked_tier   VARCHAR(20)  NOT NULL DEFAULT 'beginner'
                  CHECK (unlocked_tier IN ('beginner','intermediate','advanced')),
  lifetime_xp     INTEGER      NOT NULL DEFAULT 0,
  streak_count    INTEGER      NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS networks (
  network_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  name           VARCHAR(100) NOT NULL,
  description    TEXT,
  security_score INTEGER CHECK (security_score BETWEEN 0 AND 100),
  is_template    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS devices (
  device_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  network_id      UUID NOT NULL REFERENCES networks(network_id) ON DELETE CASCADE,
  device_name     VARCHAR(50) NOT NULL,
  device_type     VARCHAR(30) NOT NULL
                  CHECK (device_type IN ('PC','ROUTER','FIREWALL','SERVER','DATABASE')),
  ip_address      INET NOT NULL,
  subnet_mask     CIDR NOT NULL,
  security_status VARCHAR(30) NOT NULL DEFAULT 'SECURE'
                  CHECK (security_status IN ('SECURE','PROBED','BLOCKED','COMPROMISED','PIVOT')),
  pos_x           FLOAT NOT NULL DEFAULT 0,
  pos_y           FLOAT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS connections (
  connection_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  network_id       UUID NOT NULL REFERENCES networks(network_id) ON DELETE CASCADE,
  source_device_id UUID NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  target_device_id UUID NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  cost_metric      INTEGER NOT NULL DEFAULT 1 CHECK (cost_metric >= 0),
  bandwidth_mbps   INTEGER NOT NULL DEFAULT 1000,
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,
  CHECK (source_device_id <> target_device_id)
);

CREATE TABLE IF NOT EXISTS ports_services (
  service_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id       UUID NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  port_number     INTEGER NOT NULL CHECK (port_number BETWEEN 1 AND 65535),
  protocol        VARCHAR(10) NOT NULL CHECK (protocol IN ('TCP','UDP')),
  service_name    VARCHAR(50) NOT NULL,
  service_version VARCHAR(50) NOT NULL DEFAULT '1.0.0',
  is_vulnerable   BOOLEAN NOT NULL DEFAULT FALSE,
  cve_id          VARCHAR(50),
  UNIQUE (device_id, port_number, protocol)   -- port conflict rule (US-02)
);

CREATE TABLE IF NOT EXISTS firewall_rules (
  rule_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id        UUID NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  priority         INTEGER NOT NULL,
  source_cidr      CIDR NOT NULL,
  destination_cidr CIDR NOT NULL,
  protocol         VARCHAR(10) NOT NULL CHECK (protocol IN ('ANY','TCP','UDP','ICMP')),
  destination_port INTEGER CHECK (destination_port BETWEEN 1 AND 65535),
  action           VARCHAR(10) NOT NULL CHECK (action IN ('ALLOW','BLOCK')),
  UNIQUE (device_id, priority)
);

CREATE TABLE IF NOT EXISTS simulations (
  simulation_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  network_id            UUID NOT NULL REFERENCES networks(network_id) ON DELETE CASCADE,
  user_id               UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  attacker_device_id    UUID NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  target_device_id      UUID NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
  attack_type           VARCHAR(50) NOT NULL
                        CHECK (attack_type IN ('PORT_SCAN','BRUTE_FORCE','EXPLOIT','LATERAL_MOVE')),
  reachability_passed   BOOLEAN NOT NULL,
  vulnerability_matched BOOLEAN NOT NULL,
  exploit_succeeded     BOOLEAN NOT NULL,
  final_result          VARCHAR(30) NOT NULL
                        CHECK (final_result IN ('BLOCKED','REACHABLE_BUT_SECURE','EXPLOIT_FAILED','COMPROMISED')),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS simulation_steps (
  step_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  simulation_id     UUID NOT NULL REFERENCES simulations(simulation_id) ON DELETE CASCADE,
  step_number       INTEGER NOT NULL,
  current_device_id UUID REFERENCES devices(device_id) ON DELETE SET NULL,
  action_taken      VARCHAR(50) NOT NULL
                    CHECK (action_taken IN ('FORWARDED','INSPECTED','BLOCKED','EXPLOITED')),
  details           TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS token_ledger (
  transaction_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  amount           INTEGER NOT NULL,
  transaction_type VARCHAR(30) NOT NULL
                   CHECK (transaction_type IN ('STARTER_GRANT','COURSE_BUY','MISSION_REWARD','CTF_HINT')),
  reference_id     VARCHAR(100),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS certificates (
  certificate_id    VARCHAR(50) PRIMARY KEY,
  user_id           UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  course_name       VARCHAR(100) NOT NULL,
  tested_scope      TEXT NOT NULL,
  canonical_payload TEXT NOT NULL,
  sha256_hash       VARCHAR(64) NOT NULL,
  digital_signature TEXT NOT NULL,
  is_revoked        BOOLEAN NOT NULL DEFAULT FALSE,
  issued_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for common lookups
CREATE INDEX IF NOT EXISTS idx_networks_user     ON networks(user_id);
CREATE INDEX IF NOT EXISTS idx_devices_network   ON devices(network_id);
CREATE INDEX IF NOT EXISTS idx_conn_network      ON connections(network_id);
CREATE INDEX IF NOT EXISTS idx_ports_device      ON ports_services(device_id);
CREATE INDEX IF NOT EXISTS idx_fw_device_prio    ON firewall_rules(device_id, priority);
CREATE INDEX IF NOT EXISTS idx_sim_user          ON simulations(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_steps_sim         ON simulation_steps(simulation_id, step_number);
CREATE INDEX IF NOT EXISTS idx_ledger_user       ON token_ledger(user_id);
CREATE INDEX IF NOT EXISTS idx_cert_user         ON certificates(user_id);

-- ===================== Day 4 additions (safe to re-run: npm run db:init) =====================
-- Saved simulations remember their parameters and the security score at that moment (for What-If)
ALTER TABLE simulations ADD COLUMN IF NOT EXISTS attack_params  JSONB   NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE simulations ADD COLUMN IF NOT EXISTS security_score INTEGER CHECK (security_score BETWEEN 0 AND 100);

-- Daily mission loop + streaks
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_mission_date DATE;

CREATE TABLE IF NOT EXISTS daily_progress (
  user_id      UUID        NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  mission_date DATE        NOT NULL,                 -- the learner's LOCAL calendar day
  task_id      VARCHAR(30) NOT NULL,                 -- lesson | lab | ctf | quiz
  xp_awarded   INTEGER     NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, mission_date, task_id)
);

-- ===================== Website labs and account recovery (safe to re-run: npm run db:init) =====================
ALTER TABLE users ADD COLUMN IF NOT EXISTS recovery_hash       VARCHAR(64);                      -- SHA-256 of the recovery code
ALTER TABLE users ADD COLUMN IF NOT EXISTS show_on_leaderboard BOOLEAN NOT NULL DEFAULT FALSE;   -- opt-in only
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version       INTEGER NOT NULL DEFAULT 0;       -- +1 signs out every device

-- Chosen by the learner for the regional leaderboard, never detected. NULL = not given
ALTER TABLE users ADD COLUMN IF NOT EXISTS country CHAR(2);
ALTER TABLE users ADD COLUMN IF NOT EXISTS region  VARCHAR(10);

-- One row per learner. XP from website labs is kept apart from users.lifetime_xp, because the browser
-- reports it: it must never unlock tiers or tokens. Only the certificate for finishing the whole course reads it.
CREATE TABLE IF NOT EXISTS lab_progress (
  user_id    UUID        PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
  document   JSONB       NOT NULL,
  lab_xp     INTEGER     NOT NULL DEFAULT 0 CHECK (lab_xp >= 0),
  rooms_done INTEGER     NOT NULL DEFAULT 0 CHECK (rooms_done >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_lab_progress_xp ON lab_progress(lab_xp DESC);

-- ===================== Team rooms (safe to re-run: npm run db:init) =====================
-- The rooms and their chat live in memory only. These two tables are all that is kept.
CREATE TABLE IF NOT EXISTS user_blocks (
  blocker_id UUID        NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  blocked_id UUID        NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id)
);
CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON user_blocks(blocked_id);

-- "chat" holds the last messages of the room at the moment of the report. The learner is told this before sending it.
CREATE TABLE IF NOT EXISTS team_reports (
  report_id   UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID        NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  reported_id UUID        NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  lab         VARCHAR(60) NOT NULL,
  reason      VARCHAR(20) NOT NULL CHECK (reason IN ('rude','spam','unsafe','other')),
  chat        JSONB       NOT NULL DEFAULT '[]'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ===================== Constellation: experts and their live sessions (safe to re-run: npm run db:init) =====================
-- A person applies, puts proof_code on their public profile page, and an admin checks it there before saying yes.
CREATE TABLE IF NOT EXISTS experts (
  user_id     UUID         PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
  full_name   VARCHAR(80)  NOT NULL,
  headline    VARCHAR(100) NOT NULL,              -- job title
  company     VARCHAR(80),
  years       INTEGER      NOT NULL CHECK (years BETWEEN 0 AND 60),
  skills      TEXT[]       NOT NULL,
  bio         VARCHAR(600) NOT NULL,
  profile_url VARCHAR(300) NOT NULL,
  proof_code  VARCHAR(20)  NOT NULL,
  version     INTEGER      NOT NULL DEFAULT 1,    -- +1 at every change, so an admin approves exactly what was on the screen
  status      VARCHAR(10)  NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','rejected')),
  review_note VARCHAR(300),
  reviewed_by UUID         REFERENCES users(user_id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_experts_status ON experts(status, created_at);
-- Made up for testing (db/sampleExperts.js). The website shows "Sample" instead of the verified tick.
ALTER TABLE experts ADD COLUMN IF NOT EXISTS is_sample BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE experts SET is_sample = TRUE WHERE proof_code = 'VITV-SAMPLE22' AND NOT is_sample;

CREATE TABLE IF NOT EXISTS expert_sessions (
  session_id UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  expert_id  UUID         NOT NULL REFERENCES experts(user_id) ON DELETE CASCADE,
  title      VARCHAR(100) NOT NULL,
  about      VARCHAR(500) NOT NULL DEFAULT '',
  starts_at  TIMESTAMPTZ  NOT NULL,
  minutes    INTEGER      NOT NULL CHECK (minutes BETWEEN 15 AND 120),
  seats      INTEGER      NOT NULL CHECK (seats BETWEEN 1 AND 12),
  status     VARCHAR(10)  NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','live','ended','cancelled')),
  live_at    TIMESTAMPTZ,                         -- renewed every minute while it runs, so a crashed server leaves no "live" behind
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_expert_sessions_time   ON expert_sessions(status, starts_at);
CREATE INDEX IF NOT EXISTS idx_expert_sessions_expert ON expert_sessions(expert_id);

CREATE TABLE IF NOT EXISTS session_seats (
  session_id UUID        NOT NULL REFERENCES expert_sessions(session_id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (session_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_session_seats_user ON session_seats(user_id);

-- When the learner agreed to the ethics rules. Attack labs open only after that.
ALTER TABLE lab_progress ADD COLUMN IF NOT EXISTS pledged_at TIMESTAMPTZ;

-- ===================== Red vs Blue: finished matches (safe to re-run: npm run db:init) =====================
-- The server has played every match again with the same rules before it is saved here.
CREATE TABLE IF NOT EXISTS battles (
  battle_id UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  red_id    UUID        REFERENCES users(user_id) ON DELETE CASCADE,   -- empty: the computer attacked
  blue_id   UUID        REFERENCES users(user_id) ON DELETE CASCADE,   -- empty: the computer defended
  level     VARCHAR(10) CHECK (level IN ('easy','normal','hard')),     -- of the computer
  winner    VARCHAR(4)  NOT NULL CHECK (winner IN ('red','blue')),
  reason    VARCHAR(10) NOT NULL CHECK (reason IN ('data','time','gave-up')),
  rounds    INTEGER     NOT NULL CHECK (rounds BETWEEN 1 AND 10),
  stolen_gb INTEGER     NOT NULL CHECK (stolen_gb >= 0),
  moves     JSONB       NOT NULL,                                      -- [[red, blue], ...], one pair per round
  played_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (red_id IS DISTINCT FROM blue_id),
  CHECK ((level IS NULL) = (red_id IS NOT NULL AND blue_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_battles_red  ON battles(red_id, played_at DESC);
CREATE INDEX IF NOT EXISTS idx_battles_blue ON battles(blue_id, played_at DESC);
