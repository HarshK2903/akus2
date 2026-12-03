-- The migration runner selects the AKUS namespace before executing this file.
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE DOMAIN nonempty AS text CHECK (length(trim(value)) > 0);
CREATE TYPE role_code AS ENUM ('FACULTY','DRC_HEAD','HOD','PRINCIPAL','ADMIN');
CREATE FUNCTION today() RETURNS date LANGUAGE sql STABLE AS
'SELECT (statement_timestamp() AT TIME ZONE ''Asia/Kolkata'')::date';
CREATE TABLE departments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code nonempty UNIQUE NOT NULL,
 name nonempty NOT NULL, archived boolean NOT NULL DEFAULT false, version integer NOT NULL DEFAULT 1
);
CREATE TABLE staff_members (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), employee_id nonempty UNIQUE NOT NULL, name nonempty NOT NULL,
 official_email text NOT NULL CHECK (official_email=lower(trim(official_email)) AND official_email ~ '^[^@[:space:]]+@cmrit[.]ac[.]in$'),
 designation nonempty NOT NULL, provisioned boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1,
 UNIQUE(official_email)
);
CREATE TABLE employment_periods (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), staff_id uuid NOT NULL REFERENCES staff_members,
 joining_date date NOT NULL, separation_date date, source nonempty NOT NULL,
 CHECK(separation_date >= joining_date), UNIQUE(id,staff_id),
 EXCLUDE USING gist(staff_id WITH =, daterange(joining_date,separation_date,'[)') WITH &&)
);
CREATE TABLE department_assignments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), staff_id uuid NOT NULL, employment_id uuid NOT NULL,
 department_id uuid NOT NULL REFERENCES departments, start_date date NOT NULL, end_date date, source nonempty NOT NULL,
 FOREIGN KEY(employment_id,staff_id) REFERENCES employment_periods(id,staff_id), CHECK(end_date >= start_date),
 EXCLUDE USING gist(staff_id WITH =, daterange(start_date,end_date,'[)') WITH &&)
);
CREATE TABLE role_appointments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), staff_id uuid NOT NULL, employment_id uuid NOT NULL, role role_code NOT NULL,
 department_id uuid REFERENCES departments, start_date date NOT NULL, end_date date, source nonempty NOT NULL,
 FOREIGN KEY(employment_id,staff_id) REFERENCES employment_periods(id,staff_id), CHECK(end_date >= start_date),
 CHECK((role IN ('HOD','DRC_HEAD','FACULTY')) = (department_id IS NOT NULL)),
 EXCLUDE USING gist(staff_id WITH =, role WITH =, daterange(start_date,end_date,'[)') WITH &&),
 EXCLUDE USING gist(staff_id WITH =, daterange(start_date,end_date,'[)') WITH &&) WHERE (role IN ('DRC_HEAD','HOD')),
 EXCLUDE USING gist(department_id WITH =, role WITH =, daterange(start_date,end_date,'[)') WITH &&) WHERE (role IN ('DRC_HEAD','HOD'))
);
CREATE TABLE authority_delegations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), appointment_id uuid NOT NULL REFERENCES role_appointments,
 staff_id uuid NOT NULL REFERENCES staff_members, start_date date NOT NULL, end_date date NOT NULL CHECK(end_date>start_date),
 actions text[] NOT NULL CHECK(cardinality(actions)>0), reason nonempty NOT NULL, revoked_at timestamptz
);
CREATE VIEW current_employment AS SELECT * FROM employment_periods WHERE daterange(joining_date,separation_date,'[)') @> today();
CREATE VIEW current_authority AS SELECT a.* FROM role_appointments a
 JOIN current_employment e ON e.id=a.employment_id JOIN staff_members s ON s.id=a.staff_id AND s.provisioned
 WHERE daterange(a.start_date,a.end_date,'[)') @> today() AND (a.department_id IS NULL OR EXISTS
 (SELECT FROM department_assignments d WHERE d.employment_id=e.id AND d.department_id=a.department_id AND daterange(d.start_date,d.end_date,'[)') @> today()));
CREATE TABLE academic_years (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), start_date date UNIQUE NOT NULL CHECK(extract(month from start_date)=7 AND extract(day from start_date)=1),
 end_date date GENERATED ALWAYS AS ((start_date + interval '1 year - 1 day')::date) STORED,
 buffer_months integer NOT NULL CHECK(buffer_months>=0), status text NOT NULL DEFAULT 'PLANNED' CHECK(status IN ('PLANNED','ACTIVE','ENDED','ARCHIVED')), version integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX one_active_year ON academic_years(status) WHERE status='ACTIVE';
CREATE TABLE canonical_subjects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code nonempty UNIQUE NOT NULL, name nonempty NOT NULL, archived boolean NOT NULL DEFAULT false, version integer NOT NULL DEFAULT 1);
CREATE TABLE teaching_assignments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), staff_id uuid NOT NULL, employment_id uuid NOT NULL,
 department_id uuid NOT NULL REFERENCES departments, subject_id uuid NOT NULL REFERENCES canonical_subjects, academic_year_id uuid NOT NULL REFERENCES academic_years,
 start_date date NOT NULL, end_date date, source nonempty NOT NULL, CHECK(end_date>=start_date),
 FOREIGN KEY(employment_id,staff_id) REFERENCES employment_periods(id,staff_id)
);
CREATE TABLE annual_obligations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), staff_id uuid NOT NULL REFERENCES staff_members, academic_year_id uuid NOT NULL REFERENCES academic_years,
 eligibility_date date NOT NULL, established_at timestamptz NOT NULL DEFAULT now(), UNIQUE(staff_id,academic_year_id)
);
CREATE TABLE subject_obligations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), staff_id uuid NOT NULL, employment_id uuid NOT NULL, subject_id uuid NOT NULL REFERENCES canonical_subjects,
 first_assignment_id uuid NOT NULL REFERENCES teaching_assignments, start_date date NOT NULL,
 deadline date GENERATED ALWAYS AS ((start_date + interval '2 years')::date) STORED, FOREIGN KEY(employment_id,staff_id) REFERENCES employment_periods(id,staff_id), UNIQUE(employment_id,subject_id)
);
CREATE TABLE external_identities (
 staff_id uuid PRIMARY KEY REFERENCES staff_members, issuer text NOT NULL, subject text NOT NULL, bound_email nonempty NOT NULL,
 bound_at timestamptz NOT NULL DEFAULT now(), UNIQUE(issuer,subject)
);
CREATE TABLE sessions (
 token_hash char(64) PRIMARY KEY, staff_id uuid NOT NULL REFERENCES staff_members, csrf text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL, revoked_at timestamptz
);
CREATE INDEX sessions_by_owner ON sessions(staff_id) WHERE revoked_at IS NULL;
CREATE TABLE oidc_attempts (state_hash char(64) PRIMARY KEY, browser_hash char(64) NOT NULL, nonce text NOT NULL, verifier text NOT NULL, expires_at timestamptz NOT NULL);
CREATE TABLE authentication_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), staff_id uuid REFERENCES staff_members, event nonempty NOT NULL, request_id text NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE audit_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid REFERENCES staff_members, actor_role role_code, appointment_id uuid REFERENCES role_appointments,
 department_id uuid REFERENCES departments, resource nonempty NOT NULL, resource_id uuid NOT NULL, event nonempty NOT NULL,
 previous_state jsonb, new_state jsonb, reason nonempty NOT NULL, request_id nonempty NOT NULL, effective_date date,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(), policy_version text NOT NULL DEFAULT '2026-12-03'
);
CREATE INDEX audit_resource_history ON audit_events(resource,resource_id,recorded_at);
CREATE FUNCTION reject_history_edit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Historical events are immutable' USING ERRCODE='23514'; END $$;
CREATE TRIGGER protect_audit BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_events FOR EACH STATEMENT EXECUTE FUNCTION reject_history_edit();
CREATE TABLE notifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), staff_id uuid NOT NULL REFERENCES staff_members, event_key nonempty NOT NULL,
 message nonempty NOT NULL, path text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), read_at timestamptz, UNIQUE(staff_id,event_key)
);
CREATE TABLE idempotency_records (
 staff_id uuid NOT NULL REFERENCES staff_members, operation nonempty NOT NULL, key nonempty NOT NULL, fingerprint char(64) NOT NULL,
 result jsonb NOT NULL, PRIMARY KEY(staff_id,operation,key)
);
