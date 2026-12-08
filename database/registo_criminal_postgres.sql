-- ============================================================================
-- SISTEMA DE REGISTO CRIMINAL DA REPÚBLICA DA GUINÉ-BISSAU
-- Ministério da Justiça e dos Direitos Humanos (MJDH)
-- Direção-Geral da Administração da Justiça (DGAJ)
-- Direção de Serviço de Estatística Judiciária e Identificação Criminal (DSEJIC)
--
-- Script de Base de Dados: PostgreSQL 14+
-- Ficheiro: database/registo_criminal_postgres.sql
-- ============================================================================

-- Opcional: Criação da base de dados (executar separadamente se necessário)
-- CREATE DATABASE registo_criminal_gb
--     WITH ENCODING = 'UTF8'
--          LC_COLLATE = 'pt_PT.UTF-8'
--          LC_CTYPE = 'pt_PT.UTF-8'
--          TEMPLATE = template0;

BEGIN;

-- ============================================================================
-- 1. EXTENSÕES NECESSÁRIAS
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 2. TIPOS ENUMERADOS (DOMÍNIOS DE NEGÓCIO)
-- ============================================================================
DO $$ BEGIN
    CREATE TYPE user_role_enum AS ENUM (
        'admin',              -- Administrador de Sistema (acesso total)
        'operator_requests',  -- Operador de Atendimento e Instrução de Pedidos (não imprime nem edita certidões)
        'operator_printing',  -- Operador de Balcão e Impressão de Certidões
        'judicial',           -- Operador Judicial / Tribunal (condenações e reabilitações)
        'police'              -- Força Policial / Segurança (consultas de terreno e validação)
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE record_status_enum AS ENUM (
        'Em Aberto',
        'Cumpriu',
        'Extinta',
        'Reabilitado',
        'Prescrita'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE request_status_enum AS ENUM (
        'PENDENTE',
        'EMITIDO',
        'INDEFERIDO',
        'ANULADO'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE certificate_status_enum AS ENUM (
        'VÁLIDA',
        'EXPIRADA',
        'REVOGADA',
        'ANULADA'
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ============================================================================
-- 3. TABELAS PRINCIPAIS
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 3.1. Utilizadores do Sistema & Controlo de Acesso (RBAC)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_users (
    id              VARCHAR(20)     PRIMARY KEY,
    username        VARCHAR(80)     NOT NULL,
    password_hash   TEXT            NOT NULL,
    name            VARCHAR(150)    NOT NULL,
    role            user_role_enum  NOT NULL,
    role_label      VARCHAR(150)    NOT NULL,
    department      VARCHAR(200)    NOT NULL,
    avatar_url      TEXT,
    is_active       BOOLEAN         NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_system_users_username
    ON system_users (LOWER(TRIM(username)));

COMMENT ON TABLE system_users IS 'Operadores autenticados e perfis RBAC do Sistema de Registo Criminal.';

-- ----------------------------------------------------------------------------
-- 3.2. Configuração Oficial do Diretor, Assinatura Digital e Validade Padrão
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS director_config (
    id               SMALLINT        PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    name             VARCHAR(150)    NOT NULL,
    title            VARCHAR(255)    NOT NULL,
    department       VARCHAR(255)    NOT NULL,
    decree           VARCHAR(150)    NOT NULL,
    signature_image  TEXT            DEFAULT '',
    header_emblem    TEXT            DEFAULT '',
    seal_text        TEXT            NOT NULL,
    validity_months  SMALLINT        NOT NULL DEFAULT 3 CHECK (validity_months IN (1, 3, 6, 12)),
    updated_by       VARCHAR(20)     REFERENCES system_users(id) ON DELETE SET NULL,
    updated_at       TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE director_config IS 'Configuração singleton do Diretor, assinatura digital, brasão e prazo de validade padrão das certidões.';

-- ----------------------------------------------------------------------------
-- 3.3. Cadastro Biográfico de Cidadãos
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS citizens (
    id              VARCHAR(20)     PRIMARY KEY,
    nif             VARCHAR(50)     NOT NULL,
    name            VARCHAR(180)    NOT NULL,
    dob             DATE            NOT NULL,
    gender          VARCHAR(20)     NOT NULL CHECK (gender IN ('Masculino', 'Feminino')),
    father_name     VARCHAR(180)    NOT NULL,
    mother_name     VARCHAR(180)    NOT NULL,
    marital_status  VARCHAR(30)     NOT NULL,
    nationality     VARCHAR(80)     NOT NULL DEFAULT 'Guineense',
    birth_place     VARCHAR(120)    NOT NULL,
    address         TEXT            NOT NULL,
    created_by      VARCHAR(20)     REFERENCES system_users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_citizens_nif
    ON citizens (UPPER(TRIM(nif)));

CREATE INDEX IF NOT EXISTS ix_citizens_name
    ON citizens (LOWER(name));

CREATE INDEX IF NOT EXISTS ix_citizens_birth_place
    ON citizens (LOWER(birth_place));

COMMENT ON TABLE citizens IS 'Registo biográfico civil dos cidadãos (sem dependência de controlo fotográfico).';

-- ----------------------------------------------------------------------------
-- 3.4. Condenações Penais e Registos Criminais
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS criminal_records (
    record_id           VARCHAR(30)         PRIMARY KEY,
    citizen_id          VARCHAR(20)         NOT NULL REFERENCES citizens(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    process_number      VARCHAR(80)         NOT NULL,
    court               VARCHAR(200)        NOT NULL,
    crime_type          VARCHAR(255)        NOT NULL,
    category            VARCHAR(120)        NOT NULL,
    sentence_date       DATE                NOT NULL,
    extinction_date     DATE,
    penalty             TEXT                NOT NULL,
    status              record_status_enum  NOT NULL DEFAULT 'Em Aberto',
    rehabilitated       BOOLEAN             NOT NULL DEFAULT FALSE,
    rehabilitation_date DATE,
    auto_extinguished   BOOLEAN             NOT NULL DEFAULT FALSE,
    notes               TEXT,
    created_by          VARCHAR(20)         REFERENCES system_users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_record_dates CHECK (extinction_date IS NULL OR extinction_date >= sentence_date)
);

CREATE INDEX IF NOT EXISTS ix_criminal_records_citizen_status
    ON criminal_records (citizen_id, status);

CREATE INDEX IF NOT EXISTS ix_criminal_records_extinction
    ON criminal_records (extinction_date)
    WHERE status = 'Em Aberto' AND extinction_date IS NOT NULL;

CREATE INDEX IF NOT EXISTS ix_criminal_records_process
    ON criminal_records (UPPER(process_number));

COMMENT ON TABLE criminal_records IS 'Condenações penais transitadas em julgado, com suporte a extinção automática pela data de extinção.';

-- ----------------------------------------------------------------------------
-- 3.5. Fila de Pedidos de Certidão (Requerimentos)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS certificate_requests (
    request_id      VARCHAR(30)         PRIMARY KEY,
    citizen_id      VARCHAR(20)         NOT NULL REFERENCES citizens(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    purpose         VARCHAR(255)        NOT NULL,
    requested_by    VARCHAR(150)        NOT NULL DEFAULT 'Próprio Titular',
    payment_receipt VARCHAR(80),
    form_number     VARCHAR(80),
    request_date    TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
    status          request_status_enum NOT NULL DEFAULT 'PENDENTE',
    urgency         VARCHAR(30)         NOT NULL DEFAULT 'Normal',
    notes           TEXT,
    created_by      VARCHAR(20)         REFERENCES system_users(id) ON DELETE SET NULL,
    updated_at      TIMESTAMPTZ         NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_cert_requests_status_date
    ON certificate_requests (status, request_date DESC);

CREATE INDEX IF NOT EXISTS ix_cert_requests_citizen
    ON certificate_requests (citizen_id);

COMMENT ON TABLE certificate_requests IS 'Requerimentos de certidão em fila de instrução e emissão.';

-- ----------------------------------------------------------------------------
-- 3.6. Registo Central de Certidões Emitidas (Modelo Oficial N.º 1)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS certificates (
    code                    VARCHAR(40)             PRIMARY KEY,
    request_id              VARCHAR(30)             UNIQUE REFERENCES certificate_requests(request_id) ON DELETE SET NULL,
    citizen_id              VARCHAR(20)             NOT NULL REFERENCES citizens(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    purpose                 VARCHAR(255)            NOT NULL,
    payment_receipt         VARCHAR(80)             NOT NULL,
    form_number             VARCHAR(80)             NOT NULL,
    issue_date              DATE                    NOT NULL DEFAULT CURRENT_DATE,
    expiry_date             DATE                    NOT NULL,
    validity_months         SMALLINT                NOT NULL DEFAULT 3 CHECK (validity_months IN (1, 3, 6, 12)),
    has_records             BOOLEAN                 NOT NULL DEFAULT FALSE,
    issued_by_org           VARCHAR(255)            NOT NULL DEFAULT 'Direção-Geral da Administração da Justiça - Direção de Serviço de Estatística Judiciária e Identificação Criminal',
    issued_by_user_id       VARCHAR(20)             REFERENCES system_users(id) ON DELETE SET NULL,
    director_name_snapshot  VARCHAR(150),
    status                  certificate_status_enum NOT NULL DEFAULT 'VÁLIDA',
    created_at              TIMESTAMPTZ             NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ             NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_cert_dates CHECK (expiry_date >= issue_date),
    CONSTRAINT chk_cert_payment_nonempty CHECK (TRIM(payment_receipt) <> ''),
    CONSTRAINT chk_cert_form_nonempty CHECK (TRIM(form_number) <> '')
);

-- Regra de unicidade rigorosa: Talão de Pagamento e Impresso Físico NÃO podem repetir
CREATE UNIQUE INDEX IF NOT EXISTS ux_certificates_payment_receipt
    ON certificates (UPPER(TRIM(payment_receipt)));

CREATE UNIQUE INDEX IF NOT EXISTS ux_certificates_form_number
    ON certificates (UPPER(TRIM(form_number)));

CREATE INDEX IF NOT EXISTS ix_certificates_citizen_status
    ON certificates (citizen_id, status);

CREATE INDEX IF NOT EXISTS ix_certificates_expiry
    ON certificates (expiry_date);

COMMENT ON TABLE certificates IS 'Certidões oficiais emitidas (Modelo N.º 1), com unicidade garantida para Talão de Pagamento e Impresso Físico.';

-- ----------------------------------------------------------------------------
-- 3.7. Trilha de Auditoria Imutável (Audit Logs)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    id              BIGSERIAL       PRIMARY KEY,
    logged_at       TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    user_id         VARCHAR(20)     REFERENCES system_users(id) ON DELETE SET NULL,
    user_role_label VARCHAR(150)    NOT NULL,
    action          VARCHAR(120)    NOT NULL,
    target_nif      VARCHAR(50),
    detail          TEXT            NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_audit_logs_logged_at
    ON audit_logs (logged_at DESC);

CREATE INDEX IF NOT EXISTS ix_audit_logs_target_nif
    ON audit_logs (UPPER(TRIM(target_nif)));

COMMENT ON TABLE audit_logs IS 'Registo imutável de todas as operações sensíveis realizadas no sistema.';

-- ============================================================================
-- 4. FUNÇÕES E TRIGGERS DE INTEGRIDADE E REGRAS DE NEGÓCIO
-- ============================================================================

-- 4.1. Atualização automática da coluna updated_at
CREATE OR REPLACE FUNCTION fn_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_system_users_updated_at ON system_users;
CREATE TRIGGER trg_system_users_updated_at
    BEFORE UPDATE ON system_users
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

DROP TRIGGER IF EXISTS trg_director_config_updated_at ON director_config;
CREATE TRIGGER trg_director_config_updated_at
    BEFORE UPDATE ON director_config
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

DROP TRIGGER IF EXISTS trg_citizens_updated_at ON citizens;
CREATE TRIGGER trg_citizens_updated_at
    BEFORE UPDATE ON citizens
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

DROP TRIGGER IF EXISTS trg_criminal_records_updated_at ON criminal_records;
CREATE TRIGGER trg_criminal_records_updated_at
    BEFORE UPDATE ON criminal_records
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

DROP TRIGGER IF EXISTS trg_certificate_requests_updated_at ON certificate_requests;
CREATE TRIGGER trg_certificate_requests_updated_at
    BEFORE UPDATE ON certificate_requests
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

DROP TRIGGER IF EXISTS trg_certificates_updated_at ON certificates;
CREATE TRIGGER trg_certificates_updated_at
    BEFORE UPDATE ON certificates
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- 4.2. Normalização de códigos (NIF, Talão de Pagamento, Impresso Físico)
CREATE OR REPLACE FUNCTION fn_normalize_citizen_nif()
RETURNS TRIGGER AS $$
BEGIN
    NEW.nif := UPPER(TRIM(NEW.nif));
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_citizens_normalize_nif ON citizens;
CREATE TRIGGER trg_citizens_normalize_nif
    BEFORE INSERT OR UPDATE ON citizens
    FOR EACH ROW EXECUTE FUNCTION fn_normalize_citizen_nif();

CREATE OR REPLACE FUNCTION fn_normalize_certificate_codes()
RETURNS TRIGGER AS $$
DECLARE
    v_default_validity SMALLINT;
BEGIN
    NEW.code := UPPER(TRIM(NEW.code));
    NEW.payment_receipt := UPPER(TRIM(NEW.payment_receipt));
    NEW.form_number := UPPER(TRIM(NEW.form_number));

    -- Caso validity_months não seja fornecido, obtém da configuração oficial do Diretor
    IF NEW.validity_months IS NULL THEN
        SELECT COALESCE(validity_months, 3) INTO v_default_validity
        FROM director_config
        WHERE id = 1;
        NEW.validity_months := COALESCE(v_default_validity, 3);
    END IF;

    -- Caso expiry_date não seja fornecida, calcula automaticamente a partir de issue_date + validity_months
    IF NEW.expiry_date IS NULL THEN
        NEW.expiry_date := (NEW.issue_date + (NEW.validity_months || ' months')::INTERVAL)::DATE;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_certificates_normalize ON certificates;
CREATE TRIGGER trg_certificates_normalize
    BEFORE INSERT OR UPDATE ON certificates
    FOR EACH ROW EXECUTE FUNCTION fn_normalize_certificate_codes();

-- 4.3. Extinção automática de pena na inserção/atualização de condenações
CREATE OR REPLACE FUNCTION fn_check_record_extinction_on_write()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status = 'Em Aberto'
       AND NEW.extinction_date IS NOT NULL
       AND NEW.extinction_date <= CURRENT_DATE THEN
        NEW.status := 'Cumpriu';
        NEW.rehabilitated := TRUE;
        NEW.rehabilitation_date := COALESCE(NEW.rehabilitation_date, NEW.extinction_date);
        NEW.auto_extinguished := TRUE;
        IF COALESCE(NEW.notes, '') NOT LIKE '%[Extinção automática por prazo]%' THEN
            NEW.notes := TRIM(COALESCE(NEW.notes, '') || ' [Extinção automática por prazo]');
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_criminal_records_auto_extinct ON criminal_records;
CREATE TRIGGER trg_criminal_records_auto_extinct
    BEFORE INSERT OR UPDATE ON criminal_records
    FOR EACH ROW EXECUTE FUNCTION fn_check_record_extinction_on_write();

-- 4.4. Motor periódico de extinção automática de penas (executável via API ou pg_cron)
CREATE OR REPLACE FUNCTION fn_verify_automatic_extinctions()
RETURNS INTEGER AS $$
DECLARE
    v_rec   RECORD;
    v_count INTEGER := 0;
BEGIN
    FOR v_rec IN
        SELECT cr.record_id, cr.process_number, cr.extinction_date, c.nif, c.name
        FROM criminal_records cr
        JOIN citizens c ON c.id = cr.citizen_id
        WHERE cr.status = 'Em Aberto'
          AND cr.extinction_date IS NOT NULL
          AND cr.extinction_date <= CURRENT_DATE
    LOOP
        UPDATE criminal_records
        SET status = 'Cumpriu',
            rehabilitated = TRUE,
            rehabilitation_date = COALESCE(rehabilitation_date, v_rec.extinction_date),
            auto_extinguished = TRUE,
            notes = CASE
                WHEN COALESCE(notes, '') LIKE '%[Extinção automática por prazo]%' THEN notes
                ELSE TRIM(COALESCE(notes, '') || ' [Extinção automática por prazo]')
            END
        WHERE record_id = v_rec.record_id;

        INSERT INTO audit_logs (user_role_label, action, target_nif, detail)
        VALUES (
            'SISTEMA (MOTOR AUTOMÁTICO)',
            'Extinção Automática de Pena',
            v_rec.nif,
            FORMAT('Condenação %s (%s) extinta automaticamente por verificação da data limite (%s).',
                   v_rec.process_number, v_rec.name, v_rec.extinction_date)
        );

        v_count := v_count + 1;
    END LOOP;

    RETURN v_count;
END;
$$ LANGUAGE plpgsql;

-- 4.5. Imutabilidade rigorosa da trilha de auditoria (bloqueia UPDATE e DELETE)
CREATE OR REPLACE FUNCTION fn_prevent_audit_log_modification()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Operação não permitida: a tabela audit_logs é imutável por exigência legal.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION fn_prevent_audit_log_modification();

-- 4.6. Procedimento transacional de emissão de certidão a partir de pedido pendente
CREATE OR REPLACE FUNCTION fn_emit_certificate_from_request(
    p_request_id        VARCHAR(30),
    p_payment_receipt   VARCHAR(80),
    p_form_number       VARCHAR(80),
    p_issuer_user_id    VARCHAR(20),
    p_validity_months   SMALLINT DEFAULT NULL
)
RETURNS VARCHAR(40) AS $$
DECLARE
    v_user              RECORD;
    v_req               RECORD;
    v_citizen           RECORD;
    v_director          RECORD;
    v_validity          SMALLINT;
    v_has_records       BOOLEAN;
    v_cert_code         VARCHAR(40);
    v_issue_date        DATE := CURRENT_DATE;
    v_expiry_date       DATE;
    v_norm_receipt      VARCHAR(80) := UPPER(TRIM(p_payment_receipt));
    v_norm_form         VARCHAR(80) := UPPER(TRIM(p_form_number));
    v_conflict_code     VARCHAR(40);
BEGIN
    -- 1. Verificar permissões do operador (Operador de Atendimento NÃO pode emitir/imprimir certidões)
    SELECT id, role, role_label, name INTO v_user
    FROM system_users
    WHERE id = p_issuer_user_id AND is_active = TRUE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Operador emissor inválido ou inativo.';
    END IF;

    IF v_user.role NOT IN ('admin', 'operator_printing') THEN
        RAISE EXCEPTION 'Acesso Restrito: O perfil "%" não tem competência para emitir ou imprimir certidões.', v_user.role_label;
    END IF;

    -- 2. Validar obrigatoriedade e unicidade do Talão de Pagamento e do Impresso Físico
    IF v_norm_receipt IS NULL OR v_norm_receipt = '' THEN
        RAISE EXCEPTION 'É obrigatório indicar o Nº do Talão de Pagamento.';
    END IF;

    IF v_norm_form IS NULL OR v_norm_form = '' THEN
        RAISE EXCEPTION 'É obrigatório indicar o Nº do Impresso Físico Oficial.';
    END IF;

    SELECT code INTO v_conflict_code
    FROM certificates
    WHERE UPPER(TRIM(payment_receipt)) = v_norm_receipt;
    IF FOUND THEN
        RAISE EXCEPTION 'Talão de Pagamento "%" INVÁLIDO: Já foi utilizado na Certidão %.', v_norm_receipt, v_conflict_code;
    END IF;

    SELECT code INTO v_conflict_code
    FROM certificates
    WHERE UPPER(TRIM(form_number)) = v_norm_form;
    IF FOUND THEN
        RAISE EXCEPTION 'Nº de Impresso Físico "%" INVÁLIDO: Já foi utilizado na Certidão %.', v_norm_form, v_conflict_code;
    END IF;

    -- 3. Localizar pedido pendente
    SELECT * INTO v_req
    FROM certificate_requests
    WHERE request_id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pedido % não encontrado.', p_request_id;
    END IF;

    IF v_req.status <> 'PENDENTE' THEN
        RAISE EXCEPTION 'O pedido % não se encontra pendente (estado atual: %).', p_request_id, v_req.status;
    END IF;

    -- 4. Atualizar extinções automáticas antes de avaliar antecedentes
    PERFORM fn_verify_automatic_extinctions();

    SELECT * INTO v_citizen FROM citizens WHERE id = v_req.citizen_id;
    SELECT * INTO v_director FROM director_config WHERE id = 1;

    v_validity := COALESCE(p_validity_months, v_director.validity_months, 3);
    v_expiry_date := (v_issue_date + (v_validity || ' months')::INTERVAL)::DATE;

    SELECT EXISTS (
        SELECT 1
        FROM criminal_records
        WHERE citizen_id = v_citizen.id
          AND status = 'Em Aberto'
    ) INTO v_has_records;

    -- 5. Gerar código único de autenticidade
    v_cert_code := FORMAT(
        'RC-%s-%s-%s',
        EXTRACT(YEAR FROM CURRENT_DATE)::INT,
        LPAD((FLOOR(RANDOM() * 9000 + 1000))::INT::TEXT, 4, '0'),
        UPPER(SUBSTRING(ENCODE(gen_random_bytes(3), 'hex') FROM 1 FOR 4))
    );

    -- 6. Inserir certidão emitida
    INSERT INTO certificates (
        code, request_id, citizen_id, purpose,
        payment_receipt, form_number,
        issue_date, expiry_date, validity_months,
        has_records, issued_by_user_id, director_name_snapshot, status
    ) VALUES (
        v_cert_code, p_request_id, v_citizen.id, v_req.purpose,
        v_norm_receipt, v_norm_form,
        v_issue_date, v_expiry_date, v_validity,
        v_has_records, v_user.id, v_director.name, 'VÁLIDA'
    );

    -- 7. Atualizar pedido para EMITIDO
    UPDATE certificate_requests
    SET status = 'EMITIDO',
        payment_receipt = v_norm_receipt,
        form_number = v_norm_form
    WHERE request_id = p_request_id;

    -- 8. Registar na trilha de auditoria
    INSERT INTO audit_logs (user_id, user_role_label, action, target_nif, detail)
    VALUES (
        v_user.id,
        v_user.role_label,
        'Emissão de Certidão',
        v_citizen.nif,
        FORMAT('Certidão %s emitida (Talão: %s, Impresso: %s) para o pedido %s.',
               v_cert_code, v_norm_receipt, v_norm_form, p_request_id)
    );

    RETURN v_cert_code;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 5. VISTAS OPERACIONAIS (VIEWS)
-- ============================================================================

-- 5.1. Tabela visual segura de cidadãos (sem exposição de antecedentes penais)
CREATE OR REPLACE VIEW vw_citizens_list AS
SELECT
    id,
    name,
    nif,
    dob,
    gender,
    marital_status,
    nationality,
    birth_place,
    address,
    created_at
FROM citizens
ORDER BY name ASC;

-- 5.2. Listagem consolidada de condenações penais
CREATE OR REPLACE VIEW vw_convictions_list AS
SELECT
    cr.record_id,
    cr.process_number,
    c.id              AS citizen_id,
    c.name            AS citizen_name,
    c.nif             AS citizen_nif,
    cr.court,
    cr.crime_type,
    cr.category,
    cr.sentence_date,
    cr.extinction_date,
    cr.penalty,
    cr.status,
    cr.rehabilitated,
    cr.rehabilitation_date,
    cr.auto_extinguished,
    cr.notes
FROM criminal_records cr
JOIN citizens c ON c.id = cr.citizen_id
ORDER BY cr.sentence_date DESC;

-- 5.3. Fila de pedidos pendentes de emissão
CREATE OR REPLACE VIEW vw_pending_certificate_requests AS
SELECT
    r.request_id,
    r.citizen_id,
    c.name            AS citizen_name,
    c.nif             AS citizen_nif,
    r.purpose,
    r.requested_by,
    r.payment_receipt,
    r.form_number,
    r.request_date,
    r.urgency,
    r.status,
    r.notes
FROM certificate_requests r
JOIN citizens c ON c.id = r.citizen_id
WHERE r.status = 'PENDENTE'
ORDER BY r.request_date DESC;

-- 5.4. Portal de verificação e autenticação pública de certidões
CREATE OR REPLACE VIEW vw_public_certificate_verification AS
SELECT
    cert.code,
    c.name            AS citizen_name,
    c.nif             AS citizen_nif,
    cert.purpose,
    cert.payment_receipt,
    cert.form_number,
    cert.issue_date,
    cert.expiry_date,
    cert.validity_months,
    cert.has_records,
    cert.director_name_snapshot,
    CASE
        WHEN cert.status IN ('REVOGADA', 'ANULADA') THEN cert.status::TEXT
        WHEN cert.expiry_date < CURRENT_DATE        THEN 'EXPIRADA'
        ELSE 'VÁLIDA'
    END AS effective_status
FROM certificates cert
JOIN citizens c ON c.id = cert.citizen_id;

-- ============================================================================
-- 6. CARGA INICIAL DE DADOS (SEED DATA OFICIAL)
-- ============================================================================

-- 6.1. Utilizadores iniciais (senha padrão de demonstração: '123' com hash bcrypt)
INSERT INTO system_users (id, username, password_hash, name, role, role_label, department, avatar_url)
VALUES
    ('USR-001', 'admin',               crypt('123', gen_salt('bf')), 'Dra. Maria Odete Semedo',   'admin',             'Administrador de Sistema',                            'Ministério da Justiça e dos Direitos Humanos - Bissau',               NULL),
    ('USR-002', 'atendimento.pedidos', crypt('123', gen_salt('bf')), 'Dra. Binta Djalo',          'operator_requests', 'Operador de Atendimento e Instrução de Pedidos',      'Serviço de Atendimento e Instrução do Registo Criminal',              NULL),
    ('USR-003', 'balcao.impressao',    crypt('123', gen_salt('bf')), 'Sr. Lansana Camará',        'operator_printing', 'Operador de Balcão e Impressão de Certidões',         'Balcão Único de Emissão e Entrega de Documentos',                     NULL),
    ('USR-004', 'juiz.silva',          crypt('123', gen_salt('bf')), 'Dr. Mamadu Lamine Djalo',   'judicial',          'Operador Judicial / Tribunal',                        'Tribunal Setorial de Bissau - 1ª Secção Penal',                       NULL),
    ('USR-006', 'agente.santos',       crypt('123', gen_salt('bf')), 'Comissário Serifo Baldé',   'police',            'Força Policial / Segurança',                          'Polícia Judiciária (PJ) - Guiné-Bissau',                              NULL)
ON CONFLICT (id) DO NOTHING;

-- 6.2. Configuração oficial do Diretor
INSERT INTO director_config (
    id, name, title, department, decree,
    signature_image, header_emblem, seal_text, validity_months, updated_by
) VALUES (
    1,
    'Dr. Mamadu Aliù Djaló',
    'O Diretor de Serviço de Estatística Judiciária e Identificação Criminal',
    'Direção-Geral da Administração da Justiça - DSEJIC',
    'Despacho N.º 48/MJDH/2024',
    '',
    '',
    'REPÚBLICA DA GUINÉ-BISSAU ★ MINISTÉRIO DA JUSTIÇA ★ REGISTO CRIMINAL AUTÊNTICO',
    3,
    'USR-001'
)
ON CONFLICT (id) DO NOTHING;

-- 6.3. Cidadãos iniciais
INSERT INTO citizens (id, nif, name, dob, gender, father_name, mother_name, marital_status, nationality, birth_place, address, created_by)
VALUES
    ('CIT-001', 'BI 142098/GB', 'Bacar Sanhá',          '1987-05-14', 'Masculino', 'Malam Sanhá',         'Fatumata Djau',   'Casado',     'Guineense', 'Bissau', 'Bairro de Sintra, Casa Nº 45, Bissau', 'USR-001'),
    ('CIT-002', 'BI 289145/GB', 'Aminata Mane',         '1994-10-20', 'Feminino',  'Braima Mane',         'Aissato Baldé',   'Solteira',   'Guineense', 'Bafatá', 'Bairro de Caracol, Bissau',            'USR-001'),
    ('CIT-003', 'BI 091823/GB', 'Domingos Na Bitchita', '1980-03-11', 'Masculino', 'Tcherno Na Bitchita', 'N`Tchafna Nhaga', 'Divorciado', 'Guineense', 'Cacheu', 'Zona Comercial de Cacheu, Casa 12',    'USR-001'),
    ('CIT-004', 'BI 319284/GB', 'Binta Djalo',          '1997-07-04', 'Feminino',  'Samba Djalo',         'Mariama Cissé',   'Solteira',   'Guineense', 'Gabú',   'Bairro de Ajuda, Bissau',              'USR-001'),
    ('CIT-005', 'BI 056123/GB', 'Sene Cassamá',         '1989-12-02', 'Masculino', 'Fodé Cassamá',        'Adama Sow',       'Casado',     'Guineense', 'Bissau', 'Bairro de Pesqueiro, Bissau',          'USR-001'),
    ('CIT-006', 'BI 481920/GB', 'Malam Indjai',         '1992-04-18', 'Masculino', 'Suleimane Indjai',    'Kiatou Baldé',    'Solteiro',   'Guineense', 'Farim',  'Bairro de Bandim, Bissau',             'USR-001')
ON CONFLICT (id) DO NOTHING;

-- 6.4. Condenações iniciais
INSERT INTO criminal_records (
    record_id, citizen_id, process_number, court, crime_type, category,
    sentence_date, extinction_date, penalty, status, rehabilitated, rehabilitation_date, notes, created_by
) VALUES
    (
        'REC-2023-0192', 'CIT-001', 'Proc. 420/23.8TBIS',
        'Tribunal Setorial de Bissau - 2ª Secção Criminal',
        'Fraude Financeira e Burla Qualificada', 'Crimes Económicos',
        '2023-06-15', '2025-06-15',
        '2 anos de prisão suspensa e indemnização de 1.500.000 FCFA',
        'Cumpriu', TRUE, '2025-06-15',
        'Cumprido o período de suspensão sem novas infrações. Reabilitação concedida por sentença judicial.',
        'USR-004'
    ),
    (
        'REC-2024-0881', 'CIT-003', 'Proc. 191/24.4TBAF',
        'Tribunal Regional de Bafatá',
        'Condução Perigosa e Desobediência à Autoridade', 'Crimes Rodoviários',
        '2024-03-10', '2026-11-10',
        '120 dias de multa a 5.000 FCFA/dia e inibição de conduzir por 6 meses',
        'Em Aberto', FALSE, NULL,
        'Inibição de condução ativa até Novembro de 2026.',
        'USR-004'
    ),
    (
        'REC-2025-1104', 'CIT-005', 'Proc. 350/25.1TBIS',
        'Tribunal Setorial de Bissau - 1ª Secção Penal',
        'Falsificação de Documentos de Identificação', 'Crimes Contra a Fé Pública',
        '2025-01-14', '2028-01-14',
        '3 anos de prisão efetiva',
        'Em Aberto', FALSE, NULL,
        'Em cumprimento de pena no Estabelecimento Prisional de Mansoa. Alerta ativo.',
        'USR-004'
    )
ON CONFLICT (record_id) DO NOTHING;

-- 6.5. Pedidos de certidão iniciais
INSERT INTO certificate_requests (
    request_id, citizen_id, purpose, requested_by,
    payment_receipt, form_number, request_date, status, urgency, notes, created_by
) VALUES
    (
        'PED-2026-0089', 'CIT-004', 'Candidatura a Concurso Público (Ministério da Saúde)', 'Próprio Titular',
        'TAL-2026-1049', 'IMP-081924', '2026-08-04 16:20:00+00', 'ANULADO', 'Normal',
        'Pedido de certidão anulado.', 'USR-002'
    ),
    (
        'PED-2026-0074', 'CIT-003', 'Renovação de Carta de Condução Profissional', 'Procurador / Mandatário',
        'TAL-2026-2085', 'IMP-092831', '2026-08-04 14:05:00+00', 'PENDENTE', 'Urgente',
        'Requerimento entregue com procuração e cópia de documento.', 'USR-002'
    )
ON CONFLICT (request_id) DO NOTHING;

-- 6.6. Certidões emitidas iniciais
INSERT INTO certificates (
    code, citizen_id, purpose, payment_receipt, form_number,
    issue_date, expiry_date, validity_months, has_records,
    issued_by_user_id, director_name_snapshot, status
) VALUES
    (
        'RC-2026-9841-A9F2', 'CIT-002', 'Fins de Emprego (Função Pública)',
        'TAL-2026-0041', 'IMP-001928',
        '2026-08-01', '2026-11-01', 3, FALSE,
        'USR-003', 'Dr. Mamadu Aliù Djaló', 'VÁLIDA'
    ),
    (
        'RC-2026-4412-B8E5', 'CIT-001', 'Pedido de Visto / Viagem',
        'TAL-2026-0098', 'IMP-002471',
        '2026-07-15', '2026-10-15', 3, FALSE,
        'USR-003', 'Dr. Mamadu Aliù Djaló', 'VÁLIDA'
    )
ON CONFLICT (code) DO NOTHING;

-- 6.7. Registos iniciais de auditoria
INSERT INTO audit_logs (logged_at, user_id, user_role_label, action, target_nif, detail)
SELECT v.logged_at, v.user_id, v.user_role_label, v.action, v.target_nif, v.detail
FROM (
    VALUES
        ('2026-08-04 14:30:10+00'::TIMESTAMPTZ, 'USR-004', 'Operador Judicial / Tribunal', 'Emissão de Certidão',     'BI 289145/GB', 'Certidão emitida para Aminata Mane: Código RC-2026-9841-A9F2'),
        ('2026-08-04 11:15:42+00'::TIMESTAMPTZ, 'USR-006', 'Força Policial / Segurança',   'Consulta de Antecedentes', 'BI 056123/GB', 'Consulta de fiscalização no terreno (Bissau). Alerta de pena em aberto confirmado.'),
        ('2026-08-03 16:50:00+00'::TIMESTAMPTZ, 'USR-004', 'Operador Judicial / Tribunal', 'Registo de Condenação',    'BI 056123/GB', 'Lançamento do Proc. 350/25.1TBIS - Falsificação de Documentos.')
) AS v(logged_at, user_id, user_role_label, action, target_nif, detail)
WHERE NOT EXISTS (SELECT 1 FROM audit_logs);

COMMIT;
