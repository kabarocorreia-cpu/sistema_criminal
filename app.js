// app.js - Lógica Principal do Sistema de Registo Criminal com Autenticação e Níveis de Acesso

class CriminalRecordSystem {
    constructor() {
        this.data = this.loadData();
        
        // Garantir login como Administrador por omissão para acesso imediato a todas as ferramentas
        const adminUser = (this.data.systemUsers || []).find(u => u && u.role === 'admin') || (this.data.systemUsers || [])[0];
        this.currentUser = adminUser;
        this.saveCurrentUser();

        this.currentTab = 'citizens';
        
        this.initDOM();
        this.bindEvents();
        
        this.applyPermissions();
        this.renderAll();
    }

    loadData() {
        const stored = localStorage.getItem('registo_criminal_db_gb');
        let db;
        if (stored) {
            try {
                db = JSON.parse(stored);
            } catch (e) {
                console.error("Erro ao carregar dados locais, reiniciando.", e);
                localStorage.removeItem('registo_criminal_db_gb');
                db = null;
            }
        }
        if (!db || typeof db !== 'object') {
            db = JSON.parse(JSON.stringify(INITIAL_DATA));
        }

        db.systemUsers = JSON.parse(JSON.stringify(INITIAL_DATA.systemUsers || []));

        if (!db.citizens || !Array.isArray(db.citizens)) {
            db.citizens = JSON.parse(JSON.stringify(INITIAL_DATA.citizens || []));
        }
        db.citizens.forEach(c => {
            if (c) c.records = Array.isArray(c.records) ? c.records : [];
        });

        if (!db.certificates || !Array.isArray(db.certificates)) {
            db.certificates = JSON.parse(JSON.stringify(INITIAL_DATA.certificates || []));
        }

        if (!db.certRequests || !Array.isArray(db.certRequests)) {
            db.certRequests = JSON.parse(JSON.stringify(INITIAL_DATA.certRequests || []));
        } else {
            const p89 = db.certRequests.find(r => r && r.requestId === 'PED-2026-0089');
            if (p89) p89.status = 'ANULADO';
        }

        if (!db.auditLogs || !Array.isArray(db.auditLogs)) {
            db.auditLogs = JSON.parse(JSON.stringify(INITIAL_DATA.auditLogs || []));
        }

        delete db.prisonInmates;

        if (!db.directorConfig || typeof db.directorConfig !== 'object') {
            db.directorConfig = JSON.parse(JSON.stringify(INITIAL_DATA.directorConfig || {}));
        }

        try {
            localStorage.setItem('registo_criminal_db_gb', JSON.stringify(db));
        } catch (e) {
            console.error("Erro ao guardar em localStorage:", e);
        }
        return db;
    }

    saveData() {
        try {
            localStorage.setItem('registo_criminal_db_gb', JSON.stringify(this.data));
        } catch (e) {
            console.error("Erro ao salvar dados em localStorage:", e);
        }
    }

    resetData() {
        if (confirm("Deseja restaurar a base de dados padrão e reiniciar a sessão?")) {
            localStorage.removeItem('registo_criminal_db_gb');
            localStorage.removeItem('registo_criminal_currentUser');
            location.reload();
        }
    }

    loadCurrentUser() {
        const stored = localStorage.getItem('registo_criminal_currentUser');
        if (stored) {
            try {
                const u = JSON.parse(stored);
                if (u) return u;
            } catch (e) {}
        }
        const adminUser = this.data.systemUsers.find(usr => usr.role === 'admin');
        return adminUser || null;
    }

    saveCurrentUser() {
        if (this.currentUser) {
            localStorage.setItem('registo_criminal_currentUser', JSON.stringify(this.currentUser));
        } else {
            localStorage.removeItem('registo_criminal_currentUser');
        }
    }

    initDOM() {
        this.tabButtons = document.querySelectorAll('.tab-btn');
        this.viewContents = document.querySelectorAll('.view-content');
        
        this.searchInput = document.getElementById('searchCitizensInput');
        this.verifyInput = document.getElementById('verifyCodeInput');
        
        this.modalOverlay = document.getElementById('mainModalOverlay');
        this.modalTitle = document.getElementById('modalTitle');
        this.modalBody = document.getElementById('modalBody');
        this.modalClose = document.getElementById('modalCloseBtn');
        
        this.loginOverlay = document.getElementById('loginModalOverlay');
        this.updateMainHeaderEmblem();
    }

    bindEvents() {
        // Tab Navigation
        this.tabButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                const tab = e.currentTarget.dataset.tab;
                this.switchTab(tab);
            });
        });

        // Search Input
        if (this.searchInput) {
            this.searchInput.addEventListener('input', (e) => {
                this.renderCitizensTable(e.target.value);
            });
        }

        // Universal Modal Close (Backdrop Click & ESC Key)
        document.querySelectorAll('.modal-overlay').forEach(overlay => {
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) {
                    this.closeAllModals();
                }
            });
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.closeAllModals();
            }
        });

        // Search Input Certidões
        const searchCertsInput = document.getElementById('searchCertsInput');
        if (searchCertsInput) {
            searchCertsInput.addEventListener('input', (e) => {
                this.renderIssuedCertsTable(e.target.value);
            });
        }

        // Form Login
        const loginForm = document.getElementById('loginForm');
        if (loginForm) {
            loginForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const formData = new FormData(e.target);
                this.login(formData.get('username'), formData.get('password'));
            });
        }

        // Search Input Utilizadores
        const searchUsersInput = document.getElementById('searchUsersInput');
        if (searchUsersInput) {
            searchUsersInput.addEventListener('input', (e) => {
                this.renderUsersTable(e.target.value);
            });
        }

        // Form Novo Utilizador (Admin)
        const newUserForm = document.getElementById('newUserForm');
        if (newUserForm) {
            newUserForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleCreateUser(e.target);
            });
        }

        // Form Edição de Utilizador (Admin)
        const editUserForm = document.getElementById('editUserForm');
        if (editUserForm) {
            editUserForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleEditUser(e.target);
            });
        }

        // Form Submission: Registo de Dados Pessoais do Cidadão
        const newCitizenForm = document.getElementById('newCitizenForm');
        if (newCitizenForm) {
            newCitizenForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleRegisterCitizen(e.target);
            });
        }

        // Form Submission: Edição de Dados Pessoais do Cidadão
        const editCitizenForm = document.getElementById('editCitizenForm');
        if (editCitizenForm) {
            editCitizenForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleEditCitizen(e.target);
            });
        }

        // Form Submission: Edição de Certidão
        const editCertForm = document.getElementById('editCertForm');
        if (editCertForm) {
            editCertForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleEditCert(e.target);
            });
        }

        // Form Submission: Registo Judicial
        const newRecordForm = document.getElementById('newRecordForm');
        if (newRecordForm) {
            newRecordForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleCreateRecord(e.target);
            });
        }

        // Form Submission: Pedido de Certidão
        const issueCertForm = document.getElementById('issueCertForm');
        if (issueCertForm) {
            issueCertForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleCreateCertRequest(e.target);
            });
        }

        // Form Submission: Processamento e Emissão de Certidão
        const processRequestForm = document.getElementById('processRequestForm');
        if (processRequestForm) {
            processRequestForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleEmitCertFromRequest(e.target);
            });
        }

        // Form Submission: Edição de Pedido de Certidão Pendente
        const editCertRequestForm = document.getElementById('editCertRequestForm');
        if (editCertRequestForm) {
            editCertRequestForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleEditCertRequest(e.target);
            });
        }

        // Form Submission: Edição de Condenação Penal
        const editRecordForm = document.getElementById('editRecordForm');
        if (editRecordForm) {
            editRecordForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleEditRecord(e.target);
            });
        }

        // Pesquisa de Condenações Penais
        const searchRecordsInput = document.getElementById('searchRecordsInput');
        if (searchRecordsInput) {
            searchRecordsInput.addEventListener('input', (e) => {
                this.renderRecordsTable(e.target.value);
            });
        }

        // Pesquisa de Pedidos Pendentes
        const searchCertRequestsInput = document.getElementById('searchCertRequestsInput');
        if (searchCertRequestsInput) {
            searchCertRequestsInput.addEventListener('input', (e) => {
                this.renderCertRequestsTable(e.target.value);
            });
        }

        // Form Submission: Verificação de Certidão
        const verifyForm = document.getElementById('verifyCertForm');
        if (verifyForm) {
            verifyForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleVerifyCertificate();
            });
        }

    }

    login(username, password) {
        const u = username.trim().toLowerCase();
        const user = this.data.systemUsers.find(usr => usr.username.toLowerCase() === u && usr.password === password);
        
        if (!user) {
            this.showToast('Credenciais inválidas! Tente novamente ou use o Acesso Rápido.', 'danger');
            return;
        }

        this.currentUser = user;
        this.saveCurrentUser();
        this.closeLoginModal();
        this.applyPermissions();
        
        if (user.role === 'operator_printing') {
            this.switchTab('issued-certs');
        } else {
            this.switchTab('citizens');
        }
        this.renderAll();

        this.addAuditLog('Autenticação de Utilizador', 'N/A', `Sessão iniciada como ${user.name} (${user.roleLabel}).`);
        this.showToast(`Sessão iniciada como ${user.name} (${user.roleLabel})`, 'success');
    }

    quickLogin(username) {
        const user = this.data.systemUsers.find(usr => usr.username.toLowerCase() === username.toLowerCase());
        if (user) {
            this.login(user.username, user.password);
        }
    }

    logout() {
        if (this.currentUser) {
            this.addAuditLog('Encerramento de Sessão', 'N/A', `Utilizador ${this.currentUser.name} encerrou a sessão.`);
        }
        this.currentUser = null;
        this.saveCurrentUser();
        this.applyPermissions();
        this.openLoginModal();
        this.showToast('Sessão encerrada com sucesso.', 'info');
    }

    openLoginModal() {
        if (this.loginOverlay) this.loginOverlay.classList.add('active');
    }

    closeLoginModal() {
        if (this.loginOverlay) this.loginOverlay.classList.remove('active');
    }

    switchUserRole(roleKey) {
        let targetUser = (this.data.systemUsers || []).find(u => u && u.role === roleKey);
        if (!targetUser) {
            const roleLabels = {
                admin: 'Administrador de Sistema (Acesso Total)',
                operator_requests: 'Operador de Atendimento e Instrução',
                operator_printing: 'Operador de Balcão e Impressão',
                judicial: 'Operador Judicial / Tribunal',
                police: 'Força Policial / Segurança'
            };
            targetUser = {
                id: `USR-TEMP-${roleKey.toUpperCase()}`,
                username: roleKey,
                name: `Operador (${roleKey.toUpperCase()})`,
                role: roleKey,
                roleLabel: roleLabels[roleKey] || roleKey.toUpperCase(),
                department: 'Ministério da Justiça'
            };
        }
        this.currentUser = targetUser;
        this.saveCurrentUser();
        this.applyPermissions();
        this.renderAll();
        this.showToast(`Perfil alterado para "${this.currentUser.roleLabel}".`, 'info');
    }

    applyPermissions() {
        const user = this.currentUser;
        const profileBadge = document.getElementById('userProfileBadge');
        const loginBtn = document.getElementById('headerLoginBtn');
        const nameEl = document.getElementById('headerUserName');
        const roleSelectEl = document.getElementById('headerRoleSelect');
        const avatarEl = document.getElementById('headerUserAvatar');

        if (user) {
            if (profileBadge) profileBadge.style.display = 'flex';
            if (loginBtn) loginBtn.style.display = 'none';
            if (nameEl) nameEl.textContent = user.name;
            if (roleSelectEl) roleSelectEl.value = user.role;
            if (avatarEl) avatarEl.src = user.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&h=200&q=80';
        } else {
            if (profileBadge) profileBadge.style.display = 'none';
            if (loginBtn) loginBtn.style.display = 'inline-flex';
        }

        const role = user ? user.role : 'admin';

        // Ocultar/Exibir botões de navegação conforme o perfil
        this.tabButtons.forEach(btn => {
            const tab = btn.dataset.tab;
            let isPermitted = true;

            if (role !== 'admin') {
                if (tab === 'users' || tab === 'audit' || tab === 'director') {
                    isPermitted = false;
                } else if (tab === 'records' || tab === 'add-record') {
                    isPermitted = (role === 'judicial');
                } else if (tab === 'verify-cert') {
                    isPermitted = (role === 'judicial' || role === 'police');
                } else if (tab === 'issue-cert') {
                    isPermitted = (role === 'operator_requests' || role === 'registrar');
                } else if (tab === 'cert-requests') {
                    isPermitted = (role === 'operator_requests' || role === 'operator_printing' || role === 'registrar');
                } else if (tab === 'issued-certs') {
                    isPermitted = (role === 'operator_requests' || role === 'operator_printing');
                } else if (tab === 'citizens') {
                    isPermitted = (role !== 'operator_printing');
                }
            }

            btn.style.display = isPermitted ? 'flex' : 'none';
        });

        // Ocultar/Exibir elementos por classes de visibilidade no DOM
        document.querySelectorAll('.role-admin-only').forEach(el => {
            el.style.display = (role === 'admin') ? '' : 'none';
        });
        document.querySelectorAll('.role-judicial-only').forEach(el => {
            el.style.display = (role === 'admin' || role === 'judicial') ? '' : 'none';
        });
        document.querySelectorAll('.role-requests-only').forEach(el => {
            el.style.display = (role === 'admin' || role === 'operator_requests' || role === 'registrar') ? '' : 'none';
        });

        // Redirecionar se a aba atual não for permitida
        if (role === 'operator_printing' && (this.currentTab === 'citizens' || this.currentTab === 'records' || this.currentTab === 'add-record' || this.currentTab === 'issue-cert' || this.currentTab === 'verify-cert' || this.currentTab === 'audit' || this.currentTab === 'users')) {
            this.switchTab('issued-certs');
        } else if ((role === 'operator_requests' || role === 'registrar') && (this.currentTab === 'records' || this.currentTab === 'add-record' || this.currentTab === 'verify-cert' || this.currentTab === 'audit' || this.currentTab === 'users')) {
            this.switchTab('citizens');
        } else if (role === 'police' && (this.currentTab === 'records' || this.currentTab === 'add-record' || this.currentTab === 'issue-cert' || this.currentTab === 'audit' || this.currentTab === 'users')) {
            this.switchTab('citizens');
        } else if (role === 'judicial' && (this.currentTab === 'cert-requests' || this.currentTab === 'issued-certs' || this.currentTab === 'issue-cert' || this.currentTab === 'audit' || this.currentTab === 'users')) {
            this.switchTab('citizens');
        }
    }

    toggleSidebar(force) {
        const sidebar = document.getElementById('appSidebar');
        const backdrop = document.getElementById('sidebarBackdrop');
        if (!sidebar) return;
        const isOpen = (force !== undefined) ? force : !sidebar.classList.contains('open');
        sidebar.classList.toggle('open', isOpen);
        if (backdrop) backdrop.classList.toggle('active', isOpen);
    }

    switchTab(tabId) {
        if (window.innerWidth <= 1024) {
            this.toggleSidebar(false);
        }

        const role = this.currentUser ? this.currentUser.role : 'guest';

        // Verificação estrita de permissão da aba
        if (tabId === 'users' && role !== 'admin') return;
        if (tabId === 'audit' && role !== 'admin') return;
        if (tabId === 'director' && role !== 'admin') return;
        if ((tabId === 'records' || tabId === 'add-record') && (role !== 'admin' && role !== 'judicial')) return;
        if (tabId === 'cert-requests' && (role === 'judicial' || role === 'police')) return;
        if (tabId === 'issued-certs' && role === 'judicial') return;
        if (tabId === 'verify-cert' && (role === 'operator_requests' || role === 'operator_printing' || role === 'registrar')) return;
        if (tabId === 'issue-cert' && (role === 'judicial' || role === 'operator_printing' || role === 'police')) return;
        if (tabId === 'citizens' && role === 'operator_printing') return;

        this.currentTab = tabId;
        this.tabButtons.forEach(btn => {
            const isActive = (btn.dataset.tab === tabId) ||
                             (tabId === 'add-record' && btn.dataset.tab === 'records') ||
                             (tabId === 'add-citizen' && btn.dataset.tab === 'citizens') ||
                             (tabId === 'issue-cert' && btn.dataset.tab === 'cert-requests');
            btn.classList.toggle('active', isActive);
        });
        this.viewContents.forEach(view => {
            view.classList.toggle('active', view.id === `view-${tabId}`);
        });

        // Atualizar listagens ao mudar de aba
        if (tabId === 'citizens') this.renderCitizensTable();
        if (tabId === 'records') this.renderRecordsTable();
        if (tabId === 'add-record') this.populateCitizenSelect();
        if (tabId === 'audit') this.renderAuditLogs();
        if (tabId === 'issue-cert') this.populateCitizenSelect();
        if (tabId === 'cert-requests') this.renderCertRequestsTable();
        if (tabId === 'issued-certs') this.renderIssuedCertsTable();
        if (tabId === 'users') this.renderUsersTable();
        if (tabId === 'director') {
            this.populateDirectorForm();
            this.initSignatureCanvas();
        }
    }

    verifyAutomaticExtinctions(showToastNotification = false) {
        if (!this.data || !Array.isArray(this.data.citizens)) return 0;

        const today = new Date().toISOString().split('T')[0];
        let extinctionsCount = 0;
        const extinguishedList = [];

        this.data.citizens.forEach(citizen => {
            if (!Array.isArray(citizen.records)) return;

            citizen.records.forEach(record => {
                const extDate = (record.extinctionDate || record.expectedEndDate || '').trim();
                // Se a data de extinção tiver sido alcançada ou ultrapassada, extingue a pena automaticamente
                if (extDate && extDate <= today && record.status !== 'Cumpriu') {
                    record.status = 'Cumpriu';
                    record.rehabilitated = true;
                    record.rehabilitationDate = extDate;
                    record.autoExtinguished = true;
                    record.autoExtinctionDate = today;

                    const noteTag = `[Pena Extinta Automaticamente por Decurso do Prazo em ${extDate}]`;
                    if (!record.notes) {
                        record.notes = noteTag;
                    } else if (!record.notes.includes('Pena Extinta Automaticamente')) {
                        record.notes = `${record.notes} ${noteTag}`;
                    }

                    extinctionsCount++;
                    extinguishedList.push({
                        citizenName: citizen.name,
                        citizenNif: citizen.nif,
                        processNumber: record.processNumber,
                        extDate
                    });
                }
            });
        });

        if (extinctionsCount > 0) {
            this.saveData();
            extinguishedList.forEach(item => {
                this.addAuditLog(
                    'Extinção Automática de Pena',
                    item.citizenNif,
                    `Pena do processo ${item.processNumber} de ${item.citizenName} extinta automaticamente por decurso do prazo (${item.extDate}).`
                );
            });
            if (showToastNotification) {
                this.showToast(`⚡ ${extinctionsCount} condenação(ões) extinta(s) automaticamente por decurso da data limite!`, 'info');
            }
        }

        return extinctionsCount;
    }

    renderAll() {
        this.verifyAutomaticExtinctions();
        this.renderStats();
        this.updateMainHeaderEmblem();
        this.renderCitizensTable();
        this.renderRecordsTable();
        this.populateCitizenSelect();
        this.renderCertRequestsTable();
        this.renderIssuedCertsTable();
        this.renderAuditLogs();
        this.renderUsersTable();
    }

    getAllRecords() {
        this.verifyAutomaticExtinctions();
        const list = [];
        (this.data.citizens || []).forEach(c => {
            if (Array.isArray(c.records)) {
                c.records.forEach(r => {
                    list.push({
                        ...r,
                        citizenId: c.id,
                        citizenName: c.name,
                        citizenNif: c.nif
                    });
                });
            }
        });
        // Ordenar as condenações por data de sentença (mais recentes primeiro)
        list.sort((a, b) => new Date(b.sentenceDate || 0) - new Date(a.sentenceDate || 0));
        return list;
    }

    renderRecordsTable(query = '') {
        const tbody = document.getElementById('recordsTableBody');
        if (!tbody) return;

        const allRecords = this.getAllRecords();
        const q = (query || '').toLowerCase().trim();

        const filtered = allRecords.filter(r => {
            const ext = r.extinctionDate || r.expectedEndDate || '';
            return (r.processNumber && r.processNumber.toLowerCase().includes(q)) ||
                   (r.citizenName && r.citizenName.toLowerCase().includes(q)) ||
                   (r.citizenNif && r.citizenNif.toLowerCase().includes(q)) ||
                   (r.court && r.court.toLowerCase().includes(q)) ||
                   (r.crimeType && r.crimeType.toLowerCase().includes(q)) ||
                   (r.category && r.category.toLowerCase().includes(q)) ||
                   (r.penalty && r.penalty.toLowerCase().includes(q)) ||
                   (ext && ext.toLowerCase().includes(q)) ||
                   (r.status && r.status.toLowerCase().includes(q));
        });

        if (filtered.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="8" style="text-align:center; padding:30px; color:var(--text-muted);">
                        ${q ? `Nenhuma condenação encontrada para a pesquisa "${query}".` : 'Nenhuma condenação criminal registada no sistema.'}
                    </td>
                </tr>`;
            return;
        }

        const role = this.currentUser ? this.currentUser.role : 'guest';
        const canManage = role === 'admin' || role === 'judicial';

        tbody.innerHTML = filtered.map(r => {
            const extDate = r.extinctionDate || r.expectedEndDate;
            let statusBadge = `<span class="badge badge-danger">⚠️ ${r.status || 'Em Aberto'}</span>`;
            if (r.status === 'Cumpriu' || r.rehabilitated) {
                if (r.autoExtinguished) {
                    statusBadge = `<span class="badge badge-success" title="Pena extinta automaticamente por decurso do prazo em ${extDate}">✓ Extinta (Prazo)</span>`;
                } else {
                    statusBadge = `<span class="badge badge-success">✓ Cumpriu</span>`;
                }
            } else if (r.status === 'Suspensa') {
                statusBadge = `<span class="badge badge-warning">⏳ Suspensa</span>`;
            } else if (r.status === 'Prescrita') {
                statusBadge = `<span class="badge badge-info">⏱️ Prescrita</span>`;
            }

            return `
                <tr>
                    <td>
                        <strong class="mono" style="color:var(--gold-light); font-weight:700;">${r.processNumber || 'S/N'}</strong>
                        <div style="font-size:0.75rem; color:var(--text-dim);">${r.recordId}</div>
                    </td>
                    <td>
                        <div style="font-weight:600; color:#0f172a;">${r.citizenName}</div>
                        <div class="mono" style="font-size:0.75rem; color:var(--text-muted);">${r.citizenNif}</div>
                    </td>
                    <td style="font-size:0.85rem; max-width:180px;">${r.court || 'N/A'}</td>
                    <td>
                        <div style="font-weight:600; color:#0f172a; font-size:0.85rem;">${r.crimeType}</div>
                        <div style="font-size:0.75rem; color:var(--text-dim);">${r.category || ''}</div>
                    </td>
                    <td style="font-size:0.85rem; white-space:nowrap;">
                        <div><strong>Sentença:</strong> ${r.sentenceDate || 'N/A'}</div>
                        ${extDate ? `
                            <div style="font-size:0.75rem; color:${r.status === 'Cumpriu' ? 'var(--success)' : 'var(--gold-light)'}; font-weight:600; margin-top:2px;">
                                ${r.status === 'Cumpriu' ? '✓' : '⏳'} Extinção: ${extDate}
                            </div>
                        ` : '<div style="font-size:0.75rem; color:var(--text-dim); margin-top:2px;">Extinção: Não def.</div>'}
                    </td>
                    <td style="font-size:0.85rem; max-width:200px;">${r.penalty}</td>
                    <td>${statusBadge}</td>
                    <td style="text-align:right;">
                        <div style="display:flex; justify-content:flex-end; gap:6px; flex-wrap:wrap;">
                            <button class="btn btn-secondary" style="font-size:0.75rem; padding:4px 8px;" onclick="app.openCitizenModal('${r.citizenId}')" title="Ver ficha integral do arguido">
                                👁️ Ficha
                            </button>
                            ${canManage ? `
                                <button class="btn btn-secondary" style="font-size:0.75rem; padding:4px 8px;" onclick="app.openEditRecordModal('${r.citizenId}', '${r.recordId}')" title="Editar condenação penal">
                                    ✏️ Editar
                                </button>
                            ` : ''}
                            ${(canManage && r.status === 'Em Aberto') ? `
                                <button class="btn btn-secondary" style="font-size:0.75rem; padding:4px 8px; color:var(--success);" onclick="app.rehabilitateRecord('${r.citizenId}', '${r.recordId}')" title="Declarar pena cumprida / reabilitação judicial">
                                    ⚖️ Reabilitar
                                </button>
                            ` : ''}
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    openNewRecordForm() {
        const role = this.currentUser ? this.currentUser.role : 'guest';
        if (role !== 'admin' && role !== 'judicial') {
            this.showToast('Acesso Restrito: Apenas Magistrados Judiciais e Administradores podem lançar condenações.', 'warning');
            return;
        }

        this.populateCitizenSelect();
        const select = document.getElementById('recCitizenSelect');
        if (select) {
            select.disabled = false;
            select.dataset.locked = "false";
            select.style.opacity = '1';
            select.style.cursor = 'default';
            select.style.border = '';
            select.value = '';
        }
        const lockNotice = document.getElementById('recCitizenLockNotice');
        if (lockNotice) lockNotice.style.display = 'none';

        const form = document.getElementById('newRecordForm');
        if (form) form.reset();

        this.switchTab('add-record');
    }

    renderIssuedCertsTable(query = '') {
        const tbody = document.getElementById('issuedCertsTableBody');
        if (!tbody) return;

        const q = query.toLowerCase().trim();
        const filtered = this.data.certificates.filter(c => {
            return c.code.toLowerCase().includes(q) ||
                   c.citizenName.toLowerCase().includes(q) ||
                   c.citizenNif.toLowerCase().includes(q) ||
                   (c.paymentReceipt || '').toLowerCase().includes(q) ||
                   (c.formNumber || '').toLowerCase().includes(q) ||
                   c.purpose.toLowerCase().includes(q);
        });

        if (filtered.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="8" style="text-align:center; padding:30px; color:var(--text-muted);">
                        Nenhuma certidão emitida encontrada para a pesquisa "${query}".
                    </td>
                </tr>`;
            return;
        }

        const role = this.currentUser ? this.currentUser.role : 'guest';
        const canRevoke = role === 'admin' || role === 'judicial';
        // Operador de atendimento NÃO pode editar certidões emitidas nem imprimir
        const canEditCert = role === 'admin' || role === 'operator_printing' || role === 'judicial';
        const canPrintCert = role !== 'operator_requests';
        const canViewCriminalStatus = role !== 'operator_requests' && role !== 'operator_printing';

        tbody.innerHTML = filtered.map(c => {
            const isExpired = new Date(c.expiryDate) < new Date();
            const isRevoked = c.status === 'REVOGADA' || c.status === 'ANULADA';

            let statusBadge = `<span class="badge badge-success">✓ VÁLIDA</span>`;
            if (isRevoked) {
                statusBadge = `<span class="badge badge-danger">❌ REVOGADA</span>`;
            } else if (isExpired) {
                statusBadge = `<span class="badge badge-warning">⏰ EXPIRADA</span>`;
            }

            let situationBadge = `<span style="color:var(--text-muted); font-size:0.75rem; font-style:italic;">🔒 Reservado</span>`;
            if (canViewCriminalStatus) {
                situationBadge = c.hasRecords 
                    ? `<span style="color:var(--danger); font-size:0.8rem; font-weight:bold;">⚠️ Com Registos</span>`
                    : `<span style="color:var(--success); font-size:0.8rem; font-weight:bold;">✓ Nada Consta</span>`;
            }

            return `
                <tr>
                    <td>
                        <span class="mono" style="color:var(--gold-light); font-weight:bold;">${c.code}</span>
                    </td>
                    <td>
                        <div class="citizen-info">
                            <div class="name">${c.citizenName}</div>
                            <div class="nif">${c.citizenNif}</div>
                        </div>
                    </td>
                    <td>
                        <div style="font-size:0.75rem; font-family:'JetBrains Mono', monospace;">
                            <div><strong style="color:#0f172a;">Talão:</strong> ${c.paymentReceipt || '<span style="color:var(--text-muted); font-style:italic;">N/D</span>'}</div>
                            <div><strong style="color:#0f172a;">Impresso:</strong> ${c.formNumber || '<span style="color:var(--text-muted); font-style:italic;">N/D</span>'}</div>
                        </div>
                    </td>
                    <td style="font-size:0.85rem; color:var(--text-muted);">${c.purpose}</td>
                    <td style="font-size:0.85rem;">${c.issueDate}</td>
                    <td style="font-size:0.85rem; color:${isExpired ? 'var(--warning)' : 'inherit'};">${c.expiryDate}</td>
                    <td>${statusBadge} <br>${situationBadge}</td>
                    <td style="text-align:right;">
                        <div style="display:flex; justify-content:flex-end; gap:6px;">
                            ${canPrintCert ? `
                                <button class="btn btn-secondary" style="font-size:0.75rem; padding:4px 8px;" onclick="app.quickShowCertByCode('${c.code}')">
                                    👁️ Ver / Imprimir
                                </button>
                            ` : `
                                <button class="btn btn-secondary" style="font-size:0.75rem; padding:4px 8px;" onclick="app.quickShowCertByCode('${c.code}')">
                                    👁️ Consultar
                                </button>
                            `}
                            ${canEditCert ? `
                                <button class="btn btn-secondary" style="font-size:0.75rem; padding:4px 8px; color:var(--gold-light); font-weight:600;" onclick="app.openEditCertModal('${c.code}')">
                                    ✏️ Editar
                                </button>
                            ` : ''}
                            ${(canRevoke && !isRevoked) ? `
                                <button class="btn btn-danger" style="font-size:0.75rem; padding:4px 8px;" onclick="app.revokeCertificate('${c.code}')">
                                    ❌ Revogar
                                </button>
                            ` : ''}
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    revokeCertificate(code) {
        const cert = this.data.certificates.find(c => c.code === code);
        if (!cert) return;

        if (confirm(`Tem a certeza que deseja revogar a certidão ${code} referente a ${cert.citizenName}?`)) {
            cert.status = 'REVOGADA';
            this.saveData();
            this.renderIssuedCertsTable();
            this.addAuditLog('Revogação de Certidão', cert.citizenNif, `Certidão ${code} revogada manualmente pelo operador.`);
            this.showToast(`Certidão ${code} foi revogada com sucesso.`, 'warning');
        }
    }

    renderUsersTable(query = '') {
        const tbody = document.getElementById('usersTableBody');
        if (!tbody) return;

        if (!this.data || !Array.isArray(this.data.systemUsers)) {
            this.data.systemUsers = JSON.parse(JSON.stringify(INITIAL_DATA.systemUsers));
        }

        // Excluir qualquer utilizador legado do perfil obsoleto 'registrar' ou conta antiga de Fatumata Djau
        this.data.systemUsers = this.data.systemUsers.filter(u => u && u.role !== 'registrar' && u.username !== 'registrar' && !(u.name || '').includes('Fatumata'));

        const q = (query || '').toLowerCase().trim();
        const filtered = this.data.systemUsers.filter(u => {
            if (!u) return false;
            const name = (u.name || '').toLowerCase();
            const username = (u.username || '').toLowerCase();
            const dept = (u.department || '').toLowerCase();
            const roleLabel = (u.roleLabel || '').toLowerCase();
            return name.includes(q) || username.includes(q) || dept.includes(q) || roleLabel.includes(q);
        });

        if (filtered.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align:center; padding:30px; color:var(--text-muted);">
                        Nenhum utilizador encontrado para a pesquisa "${query}".
                    </td>
                </tr>`;
            return;
        }

        const roleLabels = {
            admin: '👑 Administrador',
            operator_requests: '📝 Op. Atendimento',
            operator_printing: '🖨️ Op. Impressão',
            judicial: '⚖️ Op. Judicial',
            police: '👮 Agente Policial'
        };

        tbody.innerHTML = filtered.map(u => `
            <tr>
                <td>
                    <div class="citizen-cell">
                        <img src="${u.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&h=200&q=80'}" alt="${u.name}" class="avatar-img">
                        <div class="citizen-info">
                            <div class="name">${u.name}</div>
                            <div class="nif">${u.id}</div>
                        </div>
                    </div>
                </td>
                <td class="mono" style="color:var(--gold-light); font-weight:bold;">${u.username}</td>
                <td><span class="badge ${u.role === 'admin' ? 'badge-danger' : u.role === 'operator_requests' ? 'badge-primary' : u.role === 'operator_printing' ? 'badge-warning' : u.role === 'judicial' ? 'badge-info' : 'badge-secondary'}">${roleLabels[u.role] || (u.role || '').toUpperCase()}</span></td>
                <td style="font-size:0.85rem; color:var(--text-muted);">${u.department || 'N/A'}</td>
                <td style="text-align:right;">
                    <div style="display:flex; justify-content:flex-end; gap:6px;">
                        <button class="btn btn-secondary" style="font-size:0.75rem; padding:4px 8px;" onclick="app.openEditUserModal('${u.id}')">
                            ✏️ Editar Perfil
                        </button>
                        ${u.username !== 'admin' ? `
                            <button class="btn btn-danger" style="font-size:0.75rem; padding:4px 8px;" onclick="app.deleteUser('${u.id}')">
                                🗑️ Eliminar
                            </button>
                        ` : ''}
                    </div>
                </td>
            </tr>
        `).join('');
    }

    openEditUserModal(userId) {
        const user = this.data.systemUsers.find(u => u.id === userId);
        if (!user) return;

        const editUserId = document.getElementById('editUserId');
        const editUName = document.getElementById('editUName');
        const editUUsername = document.getElementById('editUUsername');
        const editUPassword = document.getElementById('editUPassword');
        const editURole = document.getElementById('editURole');
        const editUDept = document.getElementById('editUDept');

        if (editUserId) editUserId.value = user.id;
        if (editUName) editUName.value = user.name;
        if (editUUsername) editUUsername.value = user.username;
        if (editUPassword) editUPassword.value = '';
        if (editURole) editURole.value = user.role;
        if (editUDept) editUDept.value = user.department || '';

        const overlay = document.getElementById('editUserModalOverlay');
        if (overlay) overlay.classList.add('active');
    }

    closeEditUserModal() {
        const overlay = document.getElementById('editUserModalOverlay');
        if (overlay) overlay.classList.remove('active');
    }

    handleEditUser(form) {
        const formData = new FormData(form);
        const id = formData.get('id');
        const user = this.data.systemUsers.find(u => u.id === id);
        if (!user) return;

        const newUsername = formData.get('username').trim().toLowerCase();
        if (newUsername !== user.username) {
            const existing = this.data.systemUsers.find(u => u.username.toLowerCase() === newUsername && u.id !== id);
            if (existing) {
                this.showToast(`O username "${newUsername}" já está em uso!`, 'danger');
                return;
            }
        }

        const roleLabels = {
            admin: 'Administrador de Sistema',
            operator_requests: 'Operador de Atendimento e Instrução de Pedidos',
            operator_printing: 'Operador de Balcão e Impressão de Certidões',
            judicial: 'Operador Judicial / Tribunal',
            police: 'Força Policial / Segurança'
        };

        user.name = formData.get('name').trim();
        user.username = newUsername;
        if (formData.get('password').trim()) {
            user.password = formData.get('password').trim();
        }
        user.role = formData.get('role');
        user.roleLabel = roleLabels[user.role] || user.role.toUpperCase();
        user.department = formData.get('department').trim();

        if (this.currentUser && this.currentUser.id === user.id) {
            this.currentUser = { ...user };
            localStorage.setItem('registo_criminal_currentUser', JSON.stringify(this.currentUser));
            this.updateHeaderProfile();
            this.applyPermissions();
        }

        this.saveData();
        this.renderUsersTable();
        this.closeEditUserModal();
        this.addAuditLog('Alteração de Perfil de Utilizador', user.username, `Perfil alterado para ${user.roleLabel} (${user.department}).`);
        this.showToast(`Utilizador "${user.username}" atualizado com sucesso!`, 'success');
    }

    deleteUser(userId) {
        const user = this.data.systemUsers.find(u => u.id === userId);
        if (!user) return;

        if (user.username === 'admin') {
            this.showToast('Não é possível eliminar a conta principal de Administrador!', 'danger');
            return;
        }

        if (confirm(`Tem a certeza que deseja eliminar o utilizador "${user.name}" (${user.username})?`)) {
            this.data.systemUsers = this.data.systemUsers.filter(u => u.id !== userId);
            this.saveData();
            this.renderUsersTable();
            this.addAuditLog('Eliminação de Utilizador', user.username, `Conta do utilizador ${user.name} eliminada.`);
            this.showToast(`Utilizador "${user.name}" eliminado com sucesso.`, 'warning');
        }
    }

    handleCreateUser(form) {
        const formData = new FormData(form);
        const name = formData.get('name').trim();
        const username = formData.get('username').trim().toLowerCase();
        const password = formData.get('password').trim();
        const role = formData.get('role');
        const department = formData.get('department').trim();

        const existing = this.data.systemUsers.find(u => u.username.toLowerCase() === username);
        if (existing) {
            this.showToast(`O username "${username}" já está em uso!`, 'danger');
            return;
        }

        const roleLabels = {
            admin: 'Administrador de Sistema',
            operator_requests: 'Operador de Atendimento e Instrução de Pedidos',
            operator_printing: 'Operador de Balcão e Impressão de Certidões',
            judicial: 'Operador Judicial / Tribunal',
            police: 'Força Policial / Segurança'
        };

        const newUser = {
            id: `USR-${String(this.data.systemUsers.length + 1).padStart(3, '0')}`,
            username,
            password,
            name,
            role,
            roleLabel: roleLabels[role] || role.toUpperCase(),
            department,
            avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&h=200&q=80'
        };

        this.data.systemUsers.push(newUser);
        this.saveData();
        this.renderUsersTable();

        this.addAuditLog('Criação de Utilizador', 'N/A', `Novo operador criado: ${name} (${roleLabels[role]}).`);
        this.showToast(`Utilizador "${name}" criado com sucesso!`, 'success');

        form.reset();
    }

    renderStats() {
        const totalCitizens = this.data.citizens.length;
        
        let activeRecordsCount = 0;
        let cleanCount = 0;

        this.data.citizens.forEach(c => {
            const active = c.records.filter(r => r.status === 'Em Aberto');
            if (active.length > 0) activeRecordsCount++;
            else cleanCount++;
        });

        const totalCerts = this.data.certificates.length;

        document.getElementById('statTotalCitizens').textContent = totalCitizens;
        document.getElementById('statActiveRecords').textContent = activeRecordsCount;
        document.getElementById('statCleanRecords').textContent = cleanCount;
        document.getElementById('statIssuedCerts').textContent = totalCerts;
    }

    getCitizenAvatarHtml(photoUrl, name = '', size = '40px', shape = 'circle', extraStyle = '') {
        const hasPhoto = photoUrl && typeof photoUrl === 'string' && photoUrl.trim() !== '' && !photoUrl.includes('placeholder.com');
        const borderRadius = (shape === 'box' || shape === 'square') ? 'var(--radius-md)' : '50%';
        const sizeStyle = `width:${size}; height:${size}; flex-shrink:0;`;

        if (hasPhoto) {
            return `<img src="${photoUrl}" alt="${name}" class="avatar-img" style="${sizeStyle} object-fit:cover; border-radius:${borderRadius}; ${extraStyle}" onerror="this.onerror=null; this.outerHTML='<div class=\\'no-photo-badge ${shape === 'box' ? 'box' : ''}\\' style=\\'${sizeStyle} border-radius:${borderRadius}; ${extraStyle}\\'><span>SEM FOTO</span></div>';">`;
        }

        return `<div class="no-photo-badge ${shape === 'box' ? 'box' : ''}" style="${sizeStyle} border-radius:${borderRadius}; ${extraStyle}"><span>SEM FOTO</span></div>`;
    }

    renderCitizensTable(query = '') {
        const tbody = document.getElementById('citizensTableBody');
        if (!tbody) return;

        const q = query.toLowerCase().trim();
        const filtered = this.data.citizens.filter(c => {
            return c.name.toLowerCase().includes(q) || 
                   c.nif.toLowerCase().includes(q) ||
                   c.birthPlace.toLowerCase().includes(q);
        });

        if (filtered.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align:center; padding:30px; color:var(--text-muted);">
                        Nenhum cidadão encontrado para a pesquisa "${query}".
                    </td>
                </tr>`;
            return;
        }

        const role = this.currentUser ? this.currentUser.role : 'guest';
        const canEdit = role === 'admin' || role === 'judicial';

        tbody.innerHTML = filtered.map(c => {
            return `
                <tr>
                    <td>
                        <strong style="color:#0f172a; font-weight:600;">${c.name}</strong>
                    </td>
                    <td>
                        <span class="mono" style="font-weight:600; color:#0f172a;">${c.nif}</span>
                    </td>
                    <td>${c.dob} (${this.calculateAge(c.dob)} anos)</td>
                    <td>${c.nationality} / ${c.birthPlace}</td>
                    <td style="text-align:right;">
                        <div style="display:flex; justify-content:flex-end; gap:6px;">
                            <button class="btn btn-secondary" style="font-size:0.75rem; padding:4px 8px;" onclick="app.openCitizenModal('${c.id}')" title="Ver ficha biográfica">
                                👁️ Ficha
                            </button>
                            ${canEdit ? `
                                <button class="btn btn-secondary" style="font-size:0.75rem; padding:4px 8px; color:var(--gold-light);" onclick="app.prefillNewRecord('${c.nif}')" title="Lançar condenação criminal para este cidadão">
                                    ⚖️ + Condenação
                                </button>
                            ` : ''}
                            ${canEdit ? `
                                <button class="btn btn-secondary" style="font-size:0.75rem; padding:4px 8px;" onclick="app.openEditCitizenModal('${c.id}')" title="Editar dados pessoais e biográficos do cidadão">
                                    ✏️ Editar
                                </button>
                            ` : ''}
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    calculateAge(dobString) {
        const today = new Date();
        const birthDate = new Date(dobString);
        let age = today.getFullYear() - birthDate.getFullYear();
        const m = today.getMonth() - birthDate.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
            age--;
        }
        return age;
    }

    openCitizenModal(citizenId) {
        this.verifyAutomaticExtinctions();
        const citizen = this.data.citizens.find(c => c.id === citizenId);
        if (!citizen) return;

        const role = this.currentUser ? this.currentUser.role : 'guest';
        const isJudicialOrAdmin = role === 'judicial' || role === 'admin';
        const canViewCriminalDetails = role !== 'operator_requests' && role !== 'operator_printing';

        // Registo de auditoria da consulta
        this.addAuditLog('Consulta de Ficha Biográfica', citizen.nif, `Consulta à ficha do cidadão ${citizen.name}.`);

        this.modalTitle.textContent = `Ficha do Cidadão: ${citizen.name}`;
        
        let recordsHtml = '';
        if (!canViewCriminalDetails) {
            recordsHtml = `
                <div style="background:#f8fafc; border:1.5px solid var(--border-color); border-radius:var(--radius-md); padding:20px; text-align:center; color:var(--text-muted);">
                    <div style="font-size:1.8rem; margin-bottom:8px;">🔒</div>
                    <div style="font-weight:700; color:#0f172a; font-size:0.95rem; margin-bottom:4px;">SITUAÇÃO PENAL RESERVADA</div>
                    <div style="font-size:0.82rem;">O detalhe do cadastro de antecedentes penais está protegido por privacidade e restrito a Magistrados Judiciais, Autoridades Policiais e Administradores.</div>
                </div>
            `;
        } else if (citizen.records.length === 0) {
            recordsHtml = `
                <div class="cert-status-box cert-status-clean">
                    ✓ NADA CONSTA - REGISTO CRIMINAL LIMPO
                </div>
            `;
        } else {
            recordsHtml = citizen.records.map((r, idx) => {
                const extDate = (r.extinctionDate || r.expectedEndDate || '').trim();
                let badgeHtml = `<span class="badge ${r.status === 'Em Aberto' ? 'badge-danger' : 'badge-success'}">${r.status}</span>`;
                if (r.autoExtinguished) {
                    badgeHtml = `<span class="badge badge-success" title="Pena extinta automaticamente por decurso do prazo">✓ Extinta Automaticamente</span>`;
                }
                return `
                <div style="background:#ffffff; border:1.5px solid var(--border-color); border-radius:var(--radius-md); padding:16px; margin-bottom:12px; box-shadow:0 1px 4px rgba(0,0,0,0.04);">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                        <h4 style="color:var(--gold-light);">${r.crimeType}</h4>
                        ${badgeHtml}
                    </div>
                    <p style="font-size:0.85rem; color:var(--text-muted); margin-bottom:6px;">
                        <strong>Processo:</strong> ${r.processNumber} | <strong>Tribunal:</strong> ${r.court}
                    </p>
                    <p style="font-size:0.85rem; color:#0f172a; margin-bottom:6px;">
                        <strong>Pena Aplicada:</strong> ${r.penalty}
                    </p>
                    <p style="font-size:0.8rem; color:var(--text-dim);">
                        <strong>Data da Sentença:</strong> ${r.sentenceDate} 
                        ${extDate ? `| <strong style="color:${r.status === 'Cumpriu' ? 'var(--success)' : 'var(--gold-light)'};">Data de Extinção da Pena:</strong> ${extDate} ${r.autoExtinguished ? '(Decorrida)' : ''}` : ''} 
                        | <strong>Categoria:</strong> ${r.category}
                    </p>
                    ${r.notes ? `<p style="font-size:0.8rem; color:var(--gold-light); margin-top:6px; font-style:italic;">Note: ${r.notes}</p>` : ''}
                    
                    ${isJudicialOrAdmin ? `
                        <div style="display:flex; gap:8px; margin-top:10px; flex-wrap:wrap;">
                            <button class="btn btn-secondary" style="font-size:0.75rem; padding:4px 10px;" onclick="app.openEditRecordModal('${citizen.id}', '${r.recordId}')">
                                ✏️ Editar Condenação
                            </button>
                            ${r.status === 'Em Aberto' ? `
                                <button class="btn btn-secondary" style="font-size:0.75rem; padding:4px 10px;" onclick="app.rehabilitateRecord('${citizen.id}', '${r.recordId}')">
                                    ⚖️ Conceder Reabilitação / Extinguir Pena
                                </button>
                            ` : ''}
                        </div>
                    ` : ''}
                </div>
            `;
            }).join('');
        }

        this.modalBody.innerHTML = `
            <div style="margin-bottom:24px;">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:14px; flex-wrap:wrap; gap:12px;">
                    <div>
                        <h3 style="font-size:1.4rem; margin-bottom:4px; color:#0f172a;">${citizen.name}</h3>
                        <p style="font-size:0.9rem; color:var(--text-muted);">
                            <strong>NIF/BI:</strong> <span class="mono" style="color:var(--gold-light); font-weight:bold;">${citizen.nif}</span>
                        </p>
                    </div>
                    <span class="badge badge-info" style="font-size:0.75rem; padding:6px 12px;">Identificação Civil</span>
                </div>

                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:12px; font-size:0.88rem; background:#f8fafc; padding:16px; border-radius:var(--radius-md); border:1.5px solid #cbd5e1;">
                    <div><strong>Data Nasc.:</strong> ${citizen.dob} (${this.calculateAge(citizen.dob)} anos)</div>
                    <div><strong>Gênero:</strong> ${citizen.gender || 'N/A'}</div>
                    <div><strong>Estado Civil:</strong> ${citizen.maritalStatus || 'N/A'}</div>
                    <div><strong>Nacionalidade:</strong> ${citizen.nationality || 'Guineense'}</div>
                    <div><strong>Naturalidade:</strong> ${citizen.birthPlace}</div>
                    <div><strong>Nome do Pai:</strong> ${citizen.fatherName}</div>
                    <div><strong>Nome da Mãe:</strong> ${citizen.motherName}</div>
                    <div style="grid-column: 1 / -1;"><strong>Residência:</strong> ${citizen.address}</div>
                </div>
            </div>

            <hr style="border:0; border-top:1px solid var(--border-color); margin:20px 0;">

            <h4 style="margin-bottom:12px; display:flex; justify-content:space-between; align-items:center;">
                <span>📜 Histórico de Registos Criminais</span>
                ${isJudicialOrAdmin ? `
                    <button class="btn btn-primary" style="font-size:0.8rem; padding:6px 12px;" onclick="app.closeModal(); app.prefillNewRecord('${citizen.nif}')">
                        + Lançar Nova Condenação
                    </button>
                ` : ''}
            </h4>

            ${recordsHtml}

            <div style="margin-top:24px; display:flex; justify-content:space-between; align-items:center;">
                ${isJudicialOrAdmin ? `
                    <button class="btn btn-secondary" onclick="app.closeModal(); app.openEditCitizenModal('${citizen.id}')">
                        ✏️ Editar Dados Pessoais
                    </button>
                ` : '<div></div>'}
                <div style="display:flex; gap:12px;">
                    ${(role === 'admin' || role === 'operator_requests' || role === 'registrar') ? `
                        <button class="btn btn-cyan" onclick="app.closeModal(); app.quickGenerateCert('${citizen.nif}')">
                            📄 Gerar Certidão Oficial
                        </button>
                    ` : ''}
                    <button class="btn btn-secondary" onclick="app.closeModal()">Fechar</button>
                </div>
            </div>
        `;

        this.openModal();
    }

    handlePhotoFileUpload(event, targetInputId, previewContainerId) {
        const file = event.target.files[0];
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            this.showToast('Por favor selecione um ficheiro de imagem válido!', 'warning');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const dataUrl = e.target.result;
            const targetInput = document.getElementById(targetInputId);
            if (targetInput) targetInput.value = dataUrl;

            const previewContainer = document.getElementById(previewContainerId);
            if (previewContainer) {
                previewContainer.style.display = 'block';
                let img = previewContainer.querySelector('img');
                if (!img) {
                    img = document.createElement('img');
                    img.style.width = '80px';
                    img.style.height = '80px';
                    img.style.borderRadius = '8px';
                    img.style.objectFit = 'cover';
                    img.style.border = '2px solid var(--gold)';
                    previewContainer.appendChild(img);
                }
                img.src = dataUrl;
            }
            this.showToast(`Fotografia "${file.name}" carregada com sucesso!`, 'success');
        };
        reader.readAsDataURL(file);
    }

    clearPhoto(targetInputId, previewContainerId, fileInputId) {
        const targetInput = document.getElementById(targetInputId);
        if (targetInput) targetInput.value = '';

        const fileInput = document.getElementById(fileInputId);
        if (fileInput) fileInput.value = '';

        const previewContainer = document.getElementById(previewContainerId);
        if (previewContainer) {
            const img = previewContainer.querySelector('img');
            if (img) img.src = '';
            previewContainer.style.display = 'none';
        }

        this.showToast('Fotografia removida.', 'info');
    }

    openEditCitizenModal(citizenId) {
        const citizen = this.data.citizens.find(c => c.id === citizenId);
        if (!citizen) return;

        document.getElementById('editCitId').value = citizen.id;
        document.getElementById('editCitName').value = citizen.name;
        document.getElementById('editCitNif').value = citizen.nif;
        document.getElementById('editCitDob').value = citizen.dob;
        document.getElementById('editCitGender').value = citizen.gender || 'Masculino';
        document.getElementById('editCitFather').value = citizen.fatherName || '';
        document.getElementById('editCitMother').value = citizen.motherName || '';
        document.getElementById('editCitMarital').value = citizen.maritalStatus || 'Solteiro(a)';
        document.getElementById('editCitNationality').value = citizen.nationality || 'Guineense';
        document.getElementById('editCitBirthPlace').value = citizen.birthPlace || '';
        document.getElementById('editCitAddress').value = citizen.address || '';
        const photoInput = document.getElementById('editCitPhoto');
        if (photoInput) photoInput.value = citizen.photo || '';

        const overlay = document.getElementById('editCitizenModalOverlay');
        if (overlay) overlay.classList.add('active');
    }

    closeEditCitizenModal() {
        const overlay = document.getElementById('editCitizenModalOverlay');
        if (overlay) overlay.classList.remove('active');
    }

    handleEditCitizen(form) {
        const formData = new FormData(form);
        const id = formData.get('id');
        const citizen = this.data.citizens.find(c => c.id === id);
        if (!citizen) return;

        const oldNif = citizen.nif;
        const newNif = formData.get('nif').trim().toUpperCase();

        if (newNif !== oldNif) {
            const existing = this.data.citizens.find(c => c.nif.toUpperCase() === newNif && c.id !== id);
            if (existing) {
                this.showToast(`O NIF/BI ${newNif} já está atribuído a outro cidadão!`, 'danger');
                return;
            }
        }

        citizen.name = formData.get('name').trim();
        citizen.nif = newNif;
        citizen.dob = formData.get('dob');
        citizen.gender = formData.get('gender');
        citizen.fatherName = formData.get('fatherName').trim();
        citizen.motherName = formData.get('motherName').trim();
        citizen.maritalStatus = formData.get('maritalStatus');
        citizen.nationality = formData.get('nationality').trim();
        citizen.birthPlace = formData.get('birthPlace').trim();
        citizen.address = formData.get('address').trim();
        if (formData.get('photo')) {
            citizen.photo = formData.get('photo').trim();
        }

        this.data.certificates.forEach(cert => {
            if (cert.citizenNif === oldNif) {
                cert.citizenNif = newNif;
                cert.citizenName = citizen.name;
            }
        });

        this.saveData();
        this.renderAll();
        this.closeEditCitizenModal();
        this.addAuditLog('Edição de Dados Pessoais', newNif, `Atualização do perfil de ${citizen.name}.`);
        this.showToast(`Dados de "${citizen.name}" atualizados com sucesso!`, 'success');
    }

    openEditCertModal(certCode) {
        const role = this.currentUser ? this.currentUser.role : 'guest';
        if (role === 'operator_requests') {
            this.showToast('Acesso Restrito: O Operador de Atendimento não tem permissão para editar certidões emitidas.', 'warning');
            return;
        }

        const cert = this.data.certificates.find(c => c.code === certCode);
        if (!cert) return;

        document.getElementById('editCertCode').value = cert.code;
        document.getElementById('editCertCitizenName').value = `${cert.citizenName} (${cert.citizenNif})`;
        document.getElementById('editCertPurpose').value = cert.purpose;
        document.getElementById('editCertIssueDate').value = cert.issueDate;
        document.getElementById('editCertExpiryDate').value = cert.expiryDate;
        document.getElementById('editCertPaymentReceipt').value = cert.paymentReceipt || '';
        document.getElementById('editCertFormNumber').value = cert.formNumber || '';
        document.getElementById('editCertStatus').value = cert.status || 'VÁLIDA';

        const overlay = document.getElementById('editCertModalOverlay');
        if (overlay) overlay.classList.add('active');
    }

    closeEditCertModal() {
        const overlay = document.getElementById('editCertModalOverlay');
        if (overlay) overlay.classList.remove('active');
    }

    handleEditCert(form) {
        const formData = new FormData(form);
        const code = formData.get('code');
        const cert = this.data.certificates.find(c => c.code === code);
        if (!cert) return;

        const newPaymentReceipt = (formData.get('paymentReceipt') || '').trim().toUpperCase();
        const newFormNumber = (formData.get('formNumber') || '').trim().toUpperCase();

        if (!newPaymentReceipt) {
            this.showToast('É obrigatório indicar o Nº do Talão de Pagamento!', 'danger');
            return;
        }

        if (!newFormNumber) {
            this.showToast('É obrigatório indicar o Nº do Impresso Físico!', 'danger');
            return;
        }

        // Validação de unicidade (excluindo a própria certidão atual)
        const conflictReceipt = this.isPaymentReceiptUsed(newPaymentReceipt, code);
        if (conflictReceipt) {
            this.showToast(`Talão de Pagamento "${newPaymentReceipt}" INVÁLIDO: Já está em uso na Certidão ${conflictReceipt.code} (${conflictReceipt.citizenName})!`, 'danger');
            return;
        }

        const conflictForm = this.isFormNumberUsed(newFormNumber, code);
        if (conflictForm) {
            this.showToast(`Nº de Impresso Físico "${newFormNumber}" INVÁLIDO: Já está em uso na Certidão ${conflictForm.code} (${conflictForm.citizenName})!`, 'danger');
            return;
        }

        cert.purpose = formData.get('purpose').trim();
        cert.issueDate = formData.get('issueDate');
        cert.expiryDate = formData.get('expiryDate');
        cert.paymentReceipt = newPaymentReceipt;
        cert.formNumber = newFormNumber;
        cert.status = formData.get('status');

        this.saveData();
        this.renderAll();
        this.closeEditCertModal();
        this.addAuditLog('Edição de Certidão', cert.citizenNif, `Certidão ${code} atualizada (Talão: ${newPaymentReceipt}, Impresso: ${newFormNumber}, Status: ${cert.status}).`);
        this.showToast(`Certidão ${code} atualizada com sucesso!`, 'success');

        // Se o modal de visualização/impressão da certidão estiver ativo, re-renderiza com os dados atualizados
        const printableCert = document.getElementById('printableCert');
        if (printableCert && this.modalOverlay && this.modalOverlay.classList.contains('active')) {
            const citizen = this.data.citizens.find(c => c.nif === cert.citizenNif);
            this.showCertificateModal(cert, citizen);
        }
    }

    rehabilitateRecord(citizenId, recordId) {
        const citizen = this.data.citizens.find(c => c.id === citizenId);
        if (!citizen) return;

        const record = citizen.records.find(r => r.recordId === recordId);
        if (!record) return;

        record.status = 'Cumpriu';
        record.rehabilitated = true;
        record.rehabilitationDate = new Date().toISOString().split('T')[0];
        record.notes += " [Reabilitação concedida judicialmente]";

        this.saveData();
        this.renderAll();
        this.addAuditLog('Reabilitação Judicial', citizen.nif, `Extinção da pena do Proc. ${record.processNumber}.`);
        this.showToast('Reabilitação judicial registada com sucesso!', 'success');
        if (this.currentTab === 'records') {
            this.renderRecordsTable();
        } else {
            this.openCitizenModal(citizenId);
        }
    }

    openEditRecordModal(citizenId, recordId) {
        const citizen = this.data.citizens.find(c => c.id === citizenId);
        if (!citizen) return;

        const record = citizen.records.find(r => r.recordId === recordId);
        if (!record) return;

        document.getElementById('editRecCitizenId').value = citizen.id;
        document.getElementById('editRecRecordId').value = record.recordId;
        document.getElementById('editRecProcessNumber').value = record.processNumber || '';
        document.getElementById('editRecCourt').value = record.court || '';
        document.getElementById('editRecCrimeType').value = record.crimeType || '';
        document.getElementById('editRecCategory').value = record.category || 'Crimes Contra Pessoas / Integridade';
        document.getElementById('editRecSentenceDate').value = record.sentenceDate || '';
        const extVal = record.extinctionDate || record.expectedEndDate || '';
        const extInput = document.getElementById('editRecExpectedEndDate');
        if (extInput) extInput.value = extVal;
        document.getElementById('editRecStatus').value = record.status || 'Em Aberto';
        document.getElementById('editRecPenalty').value = record.penalty || '';
        document.getElementById('editRecNotes').value = record.notes || '';

        this.closeModal();
        const overlay = document.getElementById('editRecordModalOverlay');
        if (overlay) overlay.classList.add('active');
    }

    closeEditRecordModal() {
        const overlay = document.getElementById('editRecordModalOverlay');
        if (overlay) overlay.classList.remove('active');
    }

    handleEditRecord(form) {
        const formData = new FormData(form);
        const citizenId = formData.get('citizenId');
        const recordId = formData.get('recordId');

        const citizen = this.data.citizens.find(c => c.id === citizenId);
        if (!citizen) return;

        const record = citizen.records.find(r => r.recordId === recordId);
        if (!record) return;

        record.processNumber = formData.get('processNumber').trim();
        record.court = formData.get('court').trim();
        record.crimeType = formData.get('crimeType').trim();
        record.category = formData.get('category');
        record.sentenceDate = formData.get('sentenceDate');
        const extinctionDate = (formData.get('extinctionDate') || formData.get('expectedEndDate') || '').trim();
        record.extinctionDate = extinctionDate;
        record.expectedEndDate = extinctionDate;
        record.status = formData.get('status');
        record.penalty = formData.get('penalty').trim();
        record.notes = formData.get('notes').trim();

        const today = new Date().toISOString().split('T')[0];
        if (extinctionDate && extinctionDate <= today && record.status !== 'Cumpriu') {
            record.status = 'Cumpriu';
            record.rehabilitated = true;
            record.rehabilitationDate = extinctionDate;
            record.autoExtinguished = true;
            record.autoExtinctionDate = today;
            if (!record.notes.includes('Pena Extinta Automaticamente')) {
                record.notes = (record.notes ? `${record.notes} ` : '') + `[Pena Extinta Automaticamente por Decurso do Prazo em ${extinctionDate}]`;
            }
        } else if (record.status === 'Cumpriu') {
            record.rehabilitated = true;
            if (!record.rehabilitationDate) {
                record.rehabilitationDate = today;
            }
        }

        this.saveData();
        this.renderAll();
        this.closeEditRecordModal();
        this.addAuditLog('Edição de Condenação Penal', citizen.nif, `Registo ${record.processNumber} atualizado.`);
        this.showToast(`Condenação ${record.processNumber} atualizada com sucesso!`, 'success');
        if (this.currentTab === 'records') {
            this.renderRecordsTable();
        } else {
            this.openCitizenModal(citizen.id);
        }
    }

    updateCitizenPreviewCard(nif) {
        const card = document.getElementById('citizenPreviewCard');
        if (!card) return;

        if (!nif) {
            card.innerHTML = '';
            card.style.display = 'none';
            return;
        }

        const citizen = this.data.citizens.find(c => c.nif === nif);
        if (!citizen) {
            card.innerHTML = '';
            card.style.display = 'none';
            return;
        }

        const role = this.currentUser ? this.currentUser.role : 'guest';
        const canViewCriminalStatus = role !== 'operator_requests' && role !== 'operator_printing';

        const activeRecords = citizen.records ? citizen.records.filter(r => r.status === 'Em Aberto') : [];
        let statusHtml = `<span class="badge badge-secondary" style="opacity:0.7;">🔒 RESERVADO</span>`;
        if (canViewCriminalStatus) {
            statusHtml = activeRecords.length > 0
                ? `<span class="badge badge-danger">⚠️ COM ANTECEDENTES PENAIS (${activeRecords.length} em aberto)</span>`
                : `<span class="badge badge-success">✓ NADA CONSTA (Ficha Limpa)</span>`;
        }

        card.style.display = 'block';
        card.innerHTML = `
            <div style="background:#f8fafc; border:1.5px solid var(--border-gold); padding:16px; border-radius:var(--radius-md); position:relative;">
                <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px dashed var(--border-gold); padding-bottom:8px; margin-bottom:12px;">
                    <span style="font-weight:bold; font-size:0.85rem; color:#b45309; display:flex; align-items:center; gap:6px;">
                        🔒 IDENTIFICAÇÃO DO CIDADÃO (DADOS OFICIAIS BLOQUEADOS DO REGISTO CIVIL)
                    </span>
                    <span style="font-size:0.75rem; color:#64748b; font-style:italic;">Inalterável</span>
                </div>
                <div style="font-size:0.88rem; line-height:1.6; color:#0f172a;">
                    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:8px;">
                        <div><strong>Nome Completo:</strong> <span style="color:#0f172a; font-weight:bold;">${citizen.name}</span></div>
                        <div><strong>NIF / BI:</strong> <span class="mono" style="color:#b45309; font-weight:bold;">${citizen.nif}</span> | <strong>Data Nasc:</strong> ${citizen.dob} (${this.calculateAge(citizen.dob)} anos)</div>
                        <div><strong>Filiação:</strong> ${citizen.fatherName} & ${citizen.motherName}</div>
                        <div><strong>Naturalidade:</strong> ${citizen.birthPlace} | <strong>Situação Penal:</strong> ${statusHtml}</div>
                    </div>
                </div>
            </div>
        `;
    }

    handleRegisterCitizen(form) {
        const formData = new FormData(form);
        const name = formData.get('name').trim();
        const nif = formData.get('nif').trim().toUpperCase();
        const dob = formData.get('dob');
        const gender = formData.get('gender');
        const fatherName = formData.get('fatherName').trim();
        const motherName = formData.get('motherName').trim();
        const maritalStatus = formData.get('maritalStatus');
        const nationality = formData.get('nationality').trim();
        const birthPlace = formData.get('birthPlace').trim();
        const address = formData.get('address').trim();

        // Verificar duplicado de NIF
        const existing = this.data.citizens.find(c => c.nif.toUpperCase() === nif);
        if (existing) {
            this.showToast(`Já existe um cidadão registado com o NIF/BI ${nif}!`, 'danger');
            return;
        }

        const newCitizen = {
            id: `CIT-${String(this.data.citizens.length + 1).padStart(3, '0')}`,
            nif,
            name,
            dob,
            gender,
            fatherName,
            motherName,
            maritalStatus,
            nationality,
            birthPlace,
            photo: '',
            address,
            records: [] // Inicialmente ficha limpa ("Nada Consta")
        };

        this.data.citizens.unshift(newCitizen);
        this.saveData();
        this.renderAll();

        this.addAuditLog('Cadastro de Cidadão', nif, `Registo inicial de dados pessoais para ${name}.`);
        this.showToast(`Cidadão "${name}" cadastrado com sucesso!`, 'success');

        form.reset();
        this.switchTab('citizens');
        this.openCitizenModal(newCitizen.id);
    }

    populateCitizenSelect() {
        const select = document.getElementById('certCitizenSelect');
        const selectNewRec = document.getElementById('recCitizenSelect');
        
        if (!select) return;

        const options = this.data.citizens.map(c => `
            <option value="${c.nif}">${c.name} (${c.nif})</option>
        `).join('');

        select.innerHTML = '<option value="">-- Selecione o Cidadão --</option>' + options;
        if (selectNewRec) {
            const isLocked = selectNewRec.dataset.locked === "true";
            const currentVal = selectNewRec.value;
            selectNewRec.innerHTML = '<option value="">-- Selecione o Cidadão --</option>' + options;
            if (isLocked && currentVal) {
                selectNewRec.value = currentVal;
                selectNewRec.disabled = true;
            }
        }

        if (select.value) {
            this.updateCitizenPreviewCard(select.value);
        } else {
            this.updateCitizenPreviewCard('');
        }
    }

    prefillNewRecord(nif) {
        const role = this.currentUser ? this.currentUser.role : 'guest';
        if (role !== 'admin' && role !== 'judicial') {
            this.showToast('Acesso Restrito: Apenas Magistrados Judiciais e Administradores podem lançar condenações.', 'warning');
            return;
        }

        const citizen = this.data.citizens.find(c => c.nif === nif);
        if (!citizen) {
            this.showToast('Cidadão não encontrado no sistema.', 'danger');
            return;
        }

        this.switchTab('add-record');
        const select = document.getElementById('recCitizenSelect');
        if (select) {
            select.value = nif;
            select.disabled = true;
            select.dataset.locked = "true";
            select.style.opacity = '0.75';
            select.style.cursor = 'not-allowed';
            select.style.border = '1.5px solid var(--gold-light)';
            this.updateCitizenPreviewCard(nif);
        }

        let lockNotice = document.getElementById('recCitizenLockNotice');
        if (!lockNotice && select) {
            lockNotice = document.createElement('div');
            lockNotice.id = 'recCitizenLockNotice';
            lockNotice.style.fontSize = '0.86rem';
            lockNotice.style.color = '#78350f';
            lockNotice.style.fontWeight = '600';
            lockNotice.style.marginTop = '8px';
            lockNotice.style.padding = '10px 14px';
            lockNotice.style.background = '#fffbeb';
            lockNotice.style.border = '1.5px solid #f59e0b';
            lockNotice.style.borderRadius = 'var(--radius-md)';
            lockNotice.style.display = 'flex';
            lockNotice.style.justifyContent = 'space-between';
            lockNotice.style.alignItems = 'center';
            lockNotice.style.boxShadow = '0 2px 8px rgba(217, 119, 6, 0.12)';
            if (select.parentNode) select.parentNode.appendChild(lockNotice);
        }

        if (lockNotice) {
            lockNotice.innerHTML = `
                <span>🔒 CIDADÃO SELECIONADO E BLOQUEADO: <strong>${citizen.name} (${citizen.nif})</strong></span>
                <button type="button" class="btn btn-secondary" style="font-size:0.75rem; padding:3px 8px; color:var(--text-main);" onclick="app.unlockCitizenSelectForRecord()">🔓 Alterar Cidadão</button>
            `;
            lockNotice.style.display = 'flex';
        }

        this.showToast(`Formulário de condenação aberto para "${citizen.name}" (Cidadão Bloqueado para Segurança).`, 'info');
    }

    unlockCitizenSelectForRecord() {
        const select = document.getElementById('recCitizenSelect');
        if (select) {
            select.disabled = false;
            delete select.dataset.locked;
            select.style.opacity = '1';
            select.style.cursor = 'default';
            select.style.border = '';
        }
        const lockNotice = document.getElementById('recCitizenLockNotice');
        if (lockNotice) lockNotice.style.display = 'none';
        this.showToast('Seleção de cidadão desbloqueada.', 'info');
    }

    handleCreateRecord(form) {
        const formData = new FormData(form);
        const select = document.getElementById('recCitizenSelect');
        const citizenNif = formData.get('citizenNif') || (select ? select.value : '');
        const crimeType = formData.get('crimeType');
        const category = formData.get('category');
        const processNumber = formData.get('processNumber');
        const court = formData.get('court');
        const penalty = formData.get('penalty');
        const sentenceDate = formData.get('sentenceDate');
        const extinctionDate = (formData.get('extinctionDate') || formData.get('expectedEndDate') || '').trim();
        const notes = formData.get('notes');

        const citizen = this.data.citizens.find(c => c.nif === citizenNif);
        if (!citizen) {
            this.showToast('Cidadão não encontrado!', 'danger');
            return;
        }

        const today = new Date().toISOString().split('T')[0];
        const isAlreadyExtinguished = extinctionDate && extinctionDate <= today;

        const newRec = {
            recordId: `REC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
            processNumber,
            court,
            crimeType,
            category,
            sentenceDate,
            extinctionDate,
            expectedEndDate: extinctionDate,
            penalty,
            status: isAlreadyExtinguished ? 'Cumpriu' : 'Em Aberto',
            rehabilitated: !!isAlreadyExtinguished,
            rehabilitationDate: isAlreadyExtinguished ? extinctionDate : null,
            autoExtinguished: !!isAlreadyExtinguished,
            autoExtinctionDate: isAlreadyExtinguished ? today : null,
            notes: (notes || '') + (isAlreadyExtinguished ? ` [Pena Extinta Automaticamente por Decurso do Prazo em ${extinctionDate}]` : '')
        };

        citizen.records.push(newRec);
        this.unlockCitizenSelectForRecord();
        this.saveData();
        this.renderAll();

        this.addAuditLog('Registo de Condenação', citizen.nif, `Lançamento do ${processNumber}: ${crimeType}`);
        this.showToast('Condenação criminal lançada com sucesso no cadastro!', 'success');
        
        form.reset();
        this.switchTab('records');
    }

    renderCertRequestsTable(query = '') {
        const tbody = document.getElementById('certRequestsTableBody');
        if (!tbody) return;

        if (!this.data || !Array.isArray(this.data.certRequests)) {
            this.data.certRequests = JSON.parse(JSON.stringify(INITIAL_DATA.certRequests || []));
        }

        const q = (query || '').toLowerCase().trim();
        // Filtrar APENAS os pedidos com estado PENDENTE (ainda não emitidos)
        const pendingRequests = this.data.certRequests.filter(r => r && r.status === 'PENDENTE');

        const filtered = pendingRequests.filter(r => {
            return (r.requestId || '').toLowerCase().includes(q) ||
                   (r.citizenName || '').toLowerCase().includes(q) ||
                   (r.citizenNif || '').toLowerCase().includes(q) ||
                   (r.purpose || '').toLowerCase().includes(q);
        });

        if (filtered.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align:center; padding:30px; color:var(--text-muted);">
                        ${query ? `Nenhum pedido pendente encontrado para a pesquisa "${query}".` : '✓ Não existem pedidos de certidão pendentes de emissão neste momento.'}
                    </td>
                </tr>`;
            return;
        }

        const role = this.currentUser ? this.currentUser.role : 'guest';
        const canProcess = role === 'admin' || role === 'operator_printing' || role === 'registrar';

        tbody.innerHTML = filtered.map(r => {
            let statusBadge = `<span class="badge badge-warning">⏳ PENDENTE</span>`;
            if (r.status === 'EMITIDO') {
                statusBadge = `<span class="badge badge-success">✓ EMITIDO</span>`;
            } else if (r.status === 'INDEFERIDO' || r.status === 'REJEITADO') {
                statusBadge = `<span class="badge badge-danger">❌ INDEFERIDO</span>`;
            }

            return `
                <tr>
                    <td>
                        <span class="mono" style="color:var(--gold-light); font-weight:bold;">${r.requestId}</span>
                    </td>
                    <td>
                        <div class="citizen-info">
                            <div class="name">${r.citizenName}</div>
                            <div class="nif">${r.citizenNif}</div>
                        </div>
                    </td>
                    <td style="font-size:0.85rem; color:var(--text-muted);">${r.purpose}</td>
                    <td style="font-size:0.85rem;">${r.requestDate}</td>
                    <td style="font-size:0.85rem;">${r.requestedBy || 'Próprio Titular'}</td>
                    <td>${statusBadge}</td>
                    <td style="text-align:right;">
                        <div style="display:flex; justify-content:flex-end; gap:6px;">
                            ${(r.status === 'PENDENTE' && canProcess) ? `
                                <button class="btn btn-secondary" style="font-size:0.75rem; padding:4px 8px; color:var(--gold-light); font-weight:600;" onclick="app.openEditCertRequestModal('${r.requestId}')" title="Editar dados do pedido">
                                    ✏️ Editar
                                </button>
                                <button class="btn btn-primary" style="font-size:0.75rem; padding:4px 10px;" onclick="app.openProcessRequestModal('${r.requestId}')">
                                    ⚡ Processar & Emitir
                                </button>
                                <button class="btn btn-danger" style="font-size:0.75rem; padding:4px 8px;" onclick="app.annulRequest('${r.requestId}')" title="Anular este pedido">
                                    ❌ Anular
                                </button>
                            ` : ''}
                            ${r.status === 'EMITIDO' ? `
                                <span style="font-size:0.75rem; color:var(--success);">✓ Emitida</span>
                            ` : ''}
                        </div>
                    </td>
                </tr>
            `;
        }).join('');
    }

    // Helper: Validar se o Talão de Pagamento ou Impresso Físico já foram utilizados
    isPaymentReceiptUsed(paymentReceipt, excludeCertCode = null) {
        if (!paymentReceipt) return null;
        const normalized = paymentReceipt.trim().toUpperCase();
        return (this.data.certificates || []).find(c => 
            c.code !== excludeCertCode && 
            c.paymentReceipt && 
            c.paymentReceipt.trim().toUpperCase() === normalized
        );
    }

    isFormNumberUsed(formNumber, excludeCertCode = null) {
        if (!formNumber) return null;
        const normalized = formNumber.trim().toUpperCase();
        return (this.data.certificates || []).find(c => 
            c.code !== excludeCertCode && 
            c.formNumber && 
            c.formNumber.trim().toUpperCase() === normalized
        );
    }

    handleCreateCertRequest(form) {
        const formData = new FormData(form);
        const citizenNif = formData.get('citizenNif');
        const purpose = formData.get('purpose');
        const requestedBy = formData.get('requestedBy') || 'Próprio Titular';
        const notes = formData.get('notes') || '';
        const paymentReceipt = (formData.get('paymentReceipt') || '').trim().toUpperCase();
        const formNumber = (formData.get('formNumber') || '').trim().toUpperCase();

        const citizen = this.data.citizens.find(c => c.nif === citizenNif);
        if (!citizen) {
            this.showToast('Selecione um cidadão válido!', 'danger');
            return;
        }

        // Validação preventiva se fornecidos já no pedido
        if (paymentReceipt) {
            const conflict = this.isPaymentReceiptUsed(paymentReceipt);
            if (conflict) {
                this.showToast(`O Talão de Pagamento "${paymentReceipt}" já foi utilizado na Certidão ${conflict.code} (${conflict.citizenName})!`, 'danger');
                return;
            }
        }
        if (formNumber) {
            const conflict = this.isFormNumberUsed(formNumber);
            if (conflict) {
                this.showToast(`O Nº do Impresso Físico "${formNumber}" já foi utilizado na Certidão ${conflict.code} (${conflict.citizenName})!`, 'danger');
                return;
            }
        }

        const requestId = `PED-2026-${String(this.data.certRequests.length + 1).padStart(4, '0')}`;
        const requestDate = new Date().toISOString().replace('T', ' ').substring(0, 16);

        const newRequest = {
            requestId,
            citizenNif: citizen.nif,
            citizenName: citizen.name,
            purpose,
            paymentReceipt,
            formNumber,
            requestDate,
            requestedBy,
            status: 'PENDENTE',
            notes
        };

        if (!this.data.certRequests) this.data.certRequests = [];
        this.data.certRequests.unshift(newRequest);
        this.saveData();
        this.renderAll();

        this.addAuditLog('Novo Pedido de Certidão', citizen.nif, `Pedido ${requestId} registado para ${citizen.name} (${purpose}).`);
        this.showToast(`Pedido ${requestId} registado com sucesso e enviado para a fila de emissão!`, 'success');

        form.reset();
        this.switchTab('cert-requests');
    }

    openEditCertRequestModal(requestId) {
        const req = this.data.certRequests.find(r => r.requestId === requestId);
        if (!req) return;

        document.getElementById('editReqId').value = req.requestId;

        // Povoar lista de cidadãos no seletor
        const citSelect = document.getElementById('editReqCitizenSelect');
        if (citSelect) {
            citSelect.innerHTML = this.data.citizens.map(c => `
                <option value="${c.nif}" ${c.nif === req.citizenNif ? 'selected' : ''}>
                    ${c.name} — NIF/BI: ${c.nif} (${c.birthPlace})
                </option>
            `).join('');
        }

        const purposeSelect = document.getElementById('editReqPurpose');
        if (purposeSelect) purposeSelect.value = req.purpose || 'Fins de Emprego (Sector Privado)';

        const reqBySelect = document.getElementById('editReqRequestedBy');
        if (reqBySelect) reqBySelect.value = req.requestedBy || 'Próprio Titular';

        const paymentInput = document.getElementById('editReqPaymentReceipt');
        if (paymentInput) paymentInput.value = req.paymentReceipt || '';

        const formNumInput = document.getElementById('editReqFormNumber');
        if (formNumInput) formNumInput.value = req.formNumber || '';

        const notesInput = document.getElementById('editReqNotes');
        if (notesInput) notesInput.value = req.notes || '';

        const overlay = document.getElementById('editCertRequestModalOverlay');
        if (overlay) overlay.classList.add('active');
    }

    closeEditCertRequestModal() {
        const overlay = document.getElementById('editCertRequestModalOverlay');
        if (overlay) overlay.classList.remove('active');
    }

    handleEditCertRequest(form) {
        const formData = new FormData(form);
        const requestId = formData.get('requestId');
        const req = this.data.certRequests.find(r => r.requestId === requestId);
        if (!req) return;

        const newCitizenNif = formData.get('citizenNif');
        const citizen = this.data.citizens.find(c => c.nif === newCitizenNif);
        if (!citizen) {
            this.showToast('Selecione um cidadão válido!', 'danger');
            return;
        }

        const paymentReceipt = (formData.get('paymentReceipt') || '').trim().toUpperCase();
        const formNumber = (formData.get('formNumber') || '').trim().toUpperCase();

        // Validação preventiva de duplicados se preenchidos
        if (paymentReceipt) {
            const conflict = this.isPaymentReceiptUsed(paymentReceipt);
            if (conflict) {
                this.showToast(`Talão de Pagamento "${paymentReceipt}" INVÁLIDO: Já foi utilizado na Certidão ${conflict.code} (${conflict.citizenName})!`, 'danger');
                return;
            }
        }
        if (formNumber) {
            const conflict = this.isFormNumberUsed(formNumber);
            if (conflict) {
                this.showToast(`Nº de Impresso Físico "${formNumber}" INVÁLIDO: Já foi utilizado na Certidão ${conflict.code} (${conflict.citizenName})!`, 'danger');
                return;
            }
        }

        req.citizenNif = citizen.nif;
        req.citizenName = citizen.name;
        req.purpose = formData.get('purpose');
        req.requestedBy = formData.get('requestedBy');
        req.paymentReceipt = paymentReceipt;
        req.formNumber = formNumber;
        req.notes = (formData.get('notes') || '').trim();

        this.saveData();
        this.renderCertRequestsTable();
        this.closeEditCertRequestModal();

        this.addAuditLog('Edição de Pedido de Certidão', citizen.nif, `Pedido ${requestId} retificado (Titular: ${citizen.name}, Finalidade: ${req.purpose}).`);
        this.showToast(`Pedido pendente ${requestId} atualizado com sucesso!`, 'success');
    }

    openProcessRequestModal(requestId) {
        const req = this.data.certRequests.find(r => r.requestId === requestId);
        if (!req) return;

        const citizen = this.data.citizens.find(c => c.nif === req.citizenNif);

        document.getElementById('procReqId').value = req.requestId;
        document.getElementById('procReqCode').textContent = req.requestId;

        const role = this.currentUser ? this.currentUser.role : 'guest';
        const canViewCriminalStatus = role !== 'operator_requests' && role !== 'operator_printing';

        const activeRecords = citizen ? citizen.records.filter(r => r.status === 'Em Aberto') : [];
        let statusText = `<span style="color:var(--text-muted); font-style:italic;">🔒 RESERVADO (Acesso Protegido)</span>`;
        if (canViewCriminalStatus) {
            statusText = activeRecords.length > 0
                ? `<span style="color:var(--danger); font-weight:bold;">⚠️ COM ANTECEDENTES PENAIS (${activeRecords.length} condenação/ões ativa/s)</span>`
                : `<span style="color:var(--success); font-weight:bold;">✓ NADA CONSTA (Ficha Criminal Limpa)</span>`;
        }

        const detailsEl = document.getElementById('procCitizenDetails');
        if (detailsEl) {
            detailsEl.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px dashed var(--border-gold); padding-bottom:6px; margin-bottom:10px;">
                    <span style="font-weight:bold; font-size:0.82rem; color:#b45309; display:flex; align-items:center; gap:6px;">
                        🔒 DADOS DO CIDADÃO (REGISTO CIVIL BLOQUEADO DO PEDIDO)
                    </span>
                    <span style="font-size:0.75rem; color:#64748b; font-style:italic;">Leitura Única</span>
                </div>
                <div><strong>Cidadão Titular:</strong> ${req.citizenName} (${req.citizenNif})</div>
                <div><strong>Finalidade Declarada:</strong> ${req.purpose}</div>
                <div><strong>Data do Pedido:</strong> ${req.requestDate} (${req.requestedBy})</div>
                <div style="margin-top:8px;"><strong>Situação Penal no Registo:</strong> ${statusText}</div>
            `;
        }

        const rejectBtn = document.getElementById('rejectCertBtn');
        if (rejectBtn) {
            rejectBtn.style.display = (role === 'operator_printing') ? 'none' : 'inline-flex';
        }

        const procPaymentReceiptInput = document.getElementById('procPaymentReceipt');
        if (procPaymentReceiptInput) {
            procPaymentReceiptInput.value = req.paymentReceipt || '';
        }

        const procFormNumberInput = document.getElementById('procFormNumber');
        if (procFormNumberInput) {
            procFormNumberInput.value = req.formNumber || '';
        }

        const procValSelect = document.getElementById('procValidityMonths');
        if (procValSelect) {
            const defaultMonths = this.data.directorConfig?.validityMonths || 3;
            procValSelect.value = String(defaultMonths);
        }

        const overlay = document.getElementById('processRequestModalOverlay');
        if (overlay) overlay.classList.add('active');
    }

    closeProcessRequestModal() {
        const overlay = document.getElementById('processRequestModalOverlay');
        if (overlay) overlay.classList.remove('active');
    }

    handleEmitCertFromRequest(form) {
        const formData = new FormData(form);
        const requestId = formData.get('requestId');
        const defaultValidity = this.data.directorConfig?.validityMonths || 3;
        const validityMonths = parseInt(formData.get('validityMonths') || String(defaultValidity), 10);
        const paymentReceipt = (formData.get('paymentReceipt') || '').trim().toUpperCase();
        const formNumber = (formData.get('formNumber') || '').trim().toUpperCase();

        if (!paymentReceipt) {
            this.showToast('É obrigatório indicar o Nº do Talão de Pagamento!', 'danger');
            return;
        }

        if (!formNumber) {
            this.showToast('É obrigatório indicar o Nº do Impresso Físico Oficial!', 'danger');
            return;
        }

        // Validação rigorosa de UNICIDADE: não podem repetir
        const conflictReceipt = this.isPaymentReceiptUsed(paymentReceipt);
        if (conflictReceipt) {
            this.showToast(`Talão de Pagamento "${paymentReceipt}" INVÁLIDO: Já foi utilizado na Certidão ${conflictReceipt.code} de ${conflictReceipt.citizenName}!`, 'danger');
            return;
        }

        const conflictForm = this.isFormNumberUsed(formNumber);
        if (conflictForm) {
            this.showToast(`Nº de Impresso Físico "${formNumber}" INVÁLIDO: Já foi utilizado na Certidão ${conflictForm.code} de ${conflictForm.citizenName}!`, 'danger');
            return;
        }

        const req = this.data.certRequests.find(r => r.requestId === requestId);
        if (!req) return;

        const citizen = this.data.citizens.find(c => c.nif === req.citizenNif);
        if (!citizen) return;

        const activeRecords = citizen.records.filter(r => r.status === 'Em Aberto');
        const hasActiveRecords = activeRecords.length > 0;

        const certCode = `RC-2026-${Math.floor(1000 + Math.random() * 9000)}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
        const issueDate = new Date().toISOString().split('T')[0];
        
        const expiry = new Date();
        expiry.setMonth(expiry.getMonth() + validityMonths);
        const expiryDate = expiry.toISOString().split('T')[0];

        const certObject = {
            code: certCode,
            citizenNif: citizen.nif,
            citizenName: citizen.name,
            purpose: req.purpose,
            paymentReceipt,
            formNumber,
            issueDate,
            expiryDate,
            validityMonths,
            hasRecords: hasActiveRecords,
            issuedBy: "Direção-Geral da Administração da Justiça - Direção de Serviço de Estatística Judiciária e Identificação Criminal",
            status: "VÁLIDA"
        };

        this.data.certificates.unshift(certObject);
        req.status = 'EMITIDO';
        req.paymentReceipt = paymentReceipt;
        req.formNumber = formNumber;

        this.saveData();
        this.renderAll();
        this.closeProcessRequestModal();

        this.addAuditLog('Emissão de Certidão', citizen.nif, `Certidão ${certCode} emitida (Talão: ${paymentReceipt}, Impresso: ${formNumber}) para o pedido ${requestId}.`);
        this.showToast(`Certidão ${certCode} emitida e vinculada aos impressos físicos com sucesso!`, 'success');

        this.switchTab('issued-certs');
        this.showCertificateModal(certObject, citizen);
    }

    rejectCertRequest() {
        const requestId = document.getElementById('procReqId').value;
        const req = this.data.certRequests.find(r => r.requestId === requestId);
        if (!req) return;

        if (confirm(`Tem a certeza que deseja indeferir/rejeitar o pedido ${requestId}?`)) {
            req.status = 'INDEFERIDO';
            this.saveData();
            this.renderAll();
            this.closeProcessRequestModal();
            this.addAuditLog('Indeferimento de Pedido', req.citizenNif, `Pedido ${requestId} indeferido.`);
            this.showToast(`Pedido ${requestId} foi indeferido.`, 'warning');
        }
    }

    annulRequest(requestId) {
        let req = null;
        if (!requestId) {
            req = (this.data && Array.isArray(this.data.certRequests)) ? this.data.certRequests[0] : null;
        } else {
            req = this.data.certRequests.find(r => r.requestId === requestId);
        }

        if (!req) {
            this.showToast('Nenhum pedido encontrado para anular.', 'warning');
            return;
        }

        if (confirm(`Tem a certeza que deseja anular o pedido ${req.requestId} (${req.citizenName})?`)) {
            req.status = 'ANULADO';
            this.saveData();
            this.renderAll();
            this.addAuditLog('Anulação de Pedido', req.citizenNif, `Pedido ${req.requestId} de ${req.citizenName} foi ANULADO.`);
            this.showToast(`Pedido ${req.requestId} (${req.citizenName}) foi anulado com sucesso.`, 'warning');
        }
    }

    quickGenerateCert(citizenNif) {
        const role = this.currentUser ? this.currentUser.role : 'guest';
        if (role === 'judicial' || role === 'police' || role === 'operator_printing') {
            this.showToast('Acesso Restrito: O seu perfil não possui competência para gerar ou solicitar certidões.', 'warning');
            return;
        }
        this.switchTab('issue-cert');
        const select = document.getElementById('certCitizenSelect');
        if (select) {
            select.value = citizenNif;
            this.updateCitizenPreviewCard(citizenNif);
        }
    }

    handleIssueCertificate(form) {
        this.handleCreateCertRequest(form);
    }

    showCertificateModal(cert, citizen) {
        this.modalTitle.textContent = "Modelo Oficial N.º 1 - Certidão de Registo Criminal da República da Guiné-Bissau";
        
        const citizenRecords = (citizen && Array.isArray(citizen.records)) ? citizen.records : [];
        const hasRecords = cert.hasRecords || citizenRecords.length > 0;

        let recordsTableHtml = '';
        if (hasRecords && citizenRecords.length > 0) {
            const rows = citizenRecords.map(r => `
                <tr>
                    <td style="padding:4px 6px; font-weight:700;">${r.processNumber || r.recordId || 'Proc. N/D'}</td>
                    <td style="padding:4px 6px;">${r.crimeType || 'Crime Não Especificado'}</td>
                    <td style="padding:4px 6px;">${r.penalty || 'Pena Aplicada'}</td>
                    <td style="padding:4px 6px;">${r.court || 'Tribunal Competente'}</td>
                    <td style="padding:4px 6px;">${r.sentenceDate || 'N/D'}</td>
                </tr>
            `).join('');

            recordsTableHtml = `
                <div style="margin-top:6px; overflow-x:auto;">
                    <table class="official-convictions-table">
                        <thead>
                            <tr>
                                <th>Proc. / Registo</th>
                                <th>Crime / Condenação</th>
                                <th>Pena Aplicada</th>
                                <th>Tribunal</th>
                                <th>Data Sentença</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rows}
                        </tbody>
                    </table>
                </div>
            `;
        }

        const statusHtml = hasRecords ? `
            <div class="official-verdict official-verdict-records">
                <div class="verdict-header">⚠️ CONSTAM ANTECEDENTES PENAIS NO REGISTO CRIMINAL</div>
                <div class="verdict-body">
                    Nos termos da legislação em vigor, constam dos ficheiros informáticos centrais deste Serviço os seguintes registos criminais transitados em julgado:
                </div>
                ${recordsTableHtml}
            </div>
        ` : `
            <div class="official-verdict official-verdict-clean">
                <div class="verdict-header">✓ NADA CONSTA NO REGISTO CRIMINAL</div>
                <div class="verdict-body">
                    Certifica-se que <strong>NÃO CONSTA QUALQUER CONDENAÇÃO PENAL OU MEDIDA DE SEGURANÇA</strong> transitada em julgado nos arquivos do Registo Criminal da República da Guiné-Bissau.
                </div>
            </div>
        `;

                const dirConfig = this.data.directorConfig || {
                    name: "Dr. Mamadu Aliù Djaló",
                    title: "O Diretor de Serviço de Estatística Judiciária e Identificação Criminal",
                    decree: "Despacho N.º 48/MJDH/2024",
                    signatureImage: ""
                };

                let signatureImgHtml = '';
                if (dirConfig.signatureImage) {
                    signatureImgHtml = `<img src="${dirConfig.signatureImage}" alt="Assinatura Digital" style="max-height:42px; max-width:170px; filter:contrast(1.2); display:block; margin:0 0 2px auto;">`;
                }

                const role = this.currentUser ? this.currentUser.role : 'guest';
                const canEditThisCert = role === 'admin' || role === 'operator_printing' || role === 'judicial';
                const canPrintThisCert = role !== 'operator_requests';

                let certActionButtons = '';
                if (canEditThisCert) {
                    certActionButtons += `
                        <button class="btn btn-secondary" onclick="app.openEditCertModal('${cert.code}')" style="color:var(--gold-light); font-weight:600;">
                            ✏️ Editar Certidão
                        </button>
                    `;
                }
                if (canPrintThisCert) {
                    certActionButtons += `
                        <button class="btn btn-primary" onclick="app.printDirect()" style="background: linear-gradient(135deg, #10b981, #059669); border:none;">
                            🖨️ Impressão Rápida / Exportar PDF
                        </button>
                        <button class="btn btn-secondary" onclick="app.printCertificate()">
                            📄 Abrir em Nova Janela
                        </button>
                    `;
                } else {
                    certActionButtons += `
                        <span style="font-size:0.8rem; color:#b45309; font-weight:600; padding:6px 12px; background:#fffbeb; border:1px solid #fde68a; border-radius:4px; display:inline-flex; align-items:center; gap:6px;">
                            🔒 Impressão restrita ao Balcão de Impressão de Certidões
                        </span>
                    `;
                }
                certActionButtons += `<button class="btn btn-outline" onclick="app.closeModal()">Fechar</button>`;

                this.modalBody.innerHTML = `
            <div class="official-cert-paper" id="printableCert">
                <!-- MARCA DE ÁGUA GRANDE EM PRETO MONOCROMÁTICO -->
                <div class="official-watermark-bg">
                    ${this.getHeaderEmblemHtml(true)}
                </div>

                <!-- CABEÇALHO DA REPÚBLICA DA GUINÉ-BISSAU -->
                <div class="official-cert-top" style="text-align:center;">
                    <div class="official-emblem" style="margin:0 auto 6px auto; display:flex; justify-content:center;">
                        ${this.getHeaderEmblemHtml()}
                    </div>
                    <div class="official-hdr-titles" style="text-align:center;">
                        <div class="country">REPÚBLICA DA GUINÉ-BISSAU</div>
                        <div class="ministry">MINISTÉRIO DA JUSTIÇA E DOS DIREITOS HUMANOS</div>
                        <div class="directorate">DIREÇÃO-GERAL DA ADMINISTRAÇÃO DA JUSTIÇA</div>
                        <div class="service">DIREÇÃO DE SERVIÇO DE ESTATÍSTICA JUDICIÁRIA E IDENTIFICAÇÃO CRIMINAL</div>
                    </div>
                </div>

                <div class="official-title-banner">
                    <h2>CERTIDÃO DE REGISTO CRIMINAL</h2>
                    <span class="sub-model">MODELO OFICIAL N.º 1 (EMISSÃO INFORMÁTICA PROCESSADA)</span>
                </div>

                <div class="official-auth-strip">
                    <div><strong>CÓDIGO DE AUTENTICIDADE:</strong> <span class="mono">${cert.code}</span></div>
                    <div><strong>EMISSÃO:</strong> ${cert.issueDate}</div>
                    <div><strong>VALIDADE LEGAL:</strong> ${cert.expiryDate} (${cert.validityMonths ? `${cert.validityMonths} ${cert.validityMonths === 1 ? 'MÊS' : 'MESES'}` : (this.data.directorConfig?.validityMonths ? `${this.data.directorConfig.validityMonths} MESES` : '3 MESES')})</div>
                </div>

                <!-- LINHA DE REGISTO FINANCEIRO & PROCESSO FÍSICO -->
                <div class="official-auth-strip" style="background:#f1f5f9; border-top:none; font-size:0.75rem; color:#334155;">
                    <div><strong>TALÃO DE PAGAMENTO:</strong> <span class="mono" style="font-weight:700; color:#0f172a;">${cert.paymentReceipt || 'N/D'}</span></div>
                    <div><strong>IMPRESSO FÍSICO:</strong> <span class="mono" style="font-weight:700; color:#0f172a;">${cert.formNumber || 'N/D'}</span></div>
                    <div><strong>SISTEMA:</strong> DSEJIC / REGISTO OFICIAL</div>
                </div>

                <!-- TEXTO FORMULÁRIO LEGISLATIVO -->
                <div class="official-cert-text">
                    <!-- QUADRO DE IDENTIFICAÇÃO DO CIDADÃO -->
                    <div class="official-citizen-box">
                        <table class="citizen-details-table">
                            <tr>
                                <td class="lbl">NOME COMPLETO:</td>
                                <td class="val highlight">${citizen.name}</td>
                            </tr>
                            <tr>
                                <td class="lbl">DOC. IDENTIDADE / NIF:</td>
                                <td class="val mono">${citizen.nif}</td>
                            </tr>
                            <tr>
                                <td class="lbl">DATA DE NASCIMENTO:</td>
                                <td class="val">${citizen.dob} (${this.calculateAge(citizen.dob)} anos)</td>
                            </tr>
                            <tr>
                                <td class="lbl">NATURALIDADE / NACIONALIDADE:</td>
                                <td class="val">${citizen.birthPlace}, Guiné-Bissau (${citizen.nationality || 'Guineense'})</td>
                            </tr>
                            <tr>
                                <td class="lbl">FILIAÇÃO:</td>
                                <td class="val">Pai: ${citizen.fatherName} | Mãe: ${citizen.motherName}</td>
                            </tr>
                            <tr>
                                <td class="lbl">FINALIDADE DECLARADA:</td>
                                <td class="val">${cert.purpose}</td>
                            </tr>
                        </table>
                    </div>

                    ${statusHtml}

                    <p class="official-legal-notice">
                        A presente certidão é emitida por processamento informático e assinada digitalmente nos termos da lei, possuindo plena força probatória oficial perante quaisquer entidades públicas ou privadas na República da Guiné-Bissau ou no estrangeiro.
                    </p>
                </div>

                <div class="official-cert-bottom">
                    <div class="official-qr-block">
                        <div class="qr-code-svg">
                            <svg width="52" height="52" viewBox="0 0 100 100" fill="#000">
                                <rect x="0" y="0" width="30" height="30"/>
                                <rect x="5" y="5" width="20" height="20" fill="#fff"/>
                                <rect x="10" y="10" width="10" height="10"/>
                                <rect x="70" y="0" width="30" height="30"/>
                                <rect x="75" y="5" width="20" height="20" fill="#fff"/>
                                <rect x="80" y="10" width="10" height="10"/>
                                <rect x="0" y="70" width="30" height="30"/>
                                <rect x="5" y="75" width="20" height="20" fill="#fff"/>
                                <rect x="10" y="80" width="10" height="10"/>
                                <rect x="40" y="40" width="20" height="20"/>
                                <rect x="70" y="70" width="15" height="15"/>
                            </svg>
                        </div>
                        <span style="font-size:0.65rem; color:#64748b;">Validação por QR Code</span>
                    </div>

                    <div class="official-signature-block">
                        <div class="signer-info">
                            <div class="signer-title">O Diretor</div>
                            ${signatureImgHtml}
                            <div class="signer-name">${dirConfig.name || 'Dr. Mamadu Aliù Djaló'}</div>
                        </div>
                    </div>
                </div>
            </div>

            <div style="margin-top:20px; padding-top:14px; border-top:1px solid var(--border-gold); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                <div style="font-size:0.78rem; color:var(--text-muted); display:flex; align-items:center; gap:6px;">
                    💡 <span><strong>Dica PDF:</strong> Na caixa de impressão, escolha <em>"Salvar como PDF"</em> no Destino.</span>
                </div>
                <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
                    ${certActionButtons}
                </div>
            </div>
        `;

        this.openModal();
    }

    printDirect() {
        const role = this.currentUser ? this.currentUser.role : 'guest';
        if (role === 'operator_requests') {
            this.showToast('Acesso Restrito: O Operador de Atendimento não tem permissão para imprimir certidões.', 'warning');
            return;
        }

        this.showToast('A abrir caixa de impressão do sistema...', 'info');
        setTimeout(() => {
            window.print();
        }, 150);
    }

    printCertificate() {
        const role = this.currentUser ? this.currentUser.role : 'guest';
        if (role === 'operator_requests') {
            this.showToast('Acesso Restrito: O Operador de Atendimento não tem permissão para imprimir certidões.', 'warning');
            return;
        }

        const certElement = document.getElementById('printableCert');
        if (!certElement) {
            this.showToast('Erro: Não foi possível localizar o documento da certidão.', 'danger');
            return;
        }

        try {
            const printWindow = window.open('', '_blank', 'width=950,height=1150');
            if (!printWindow) {
                this.showToast('Popup bloqueado pelo navegador. A iniciar impressão direta...', 'info');
                window.print();
                return;
            }

            printWindow.document.write(`
                <!DOCTYPE html>
                <html lang="pt">
                <head>
                    <meta charset="UTF-8">
                    <title>Certidão de Registo Criminal - República da Guiné-Bissau</title>
                    <link rel="stylesheet" href="style.css">
                    <style>
                        @page {
                            size: A4 portrait;
                            margin: 0 !important;
                        }
                        html, body {
                            background: #ffffff !important;
                            color: #000000 !important;
                            margin: 0 !important;
                            padding: 0 !important;
                            height: 100% !important;
                            max-height: 100vh !important;
                            overflow: hidden !important;
                            font-family: 'Inter', Arial, sans-serif;
                            box-sizing: border-box;
                        }
                        .official-cert-paper {
                            background: #ffffff !important;
                            color: #000000 !important;
                            box-shadow: none !important;
                            border: none !important;
                            width: 100% !important;
                            max-width: 100% !important;
                            margin: 0 auto !important;
                            padding: 6mm 10mm !important;
                            box-sizing: border-box;
                            position: relative !important;
                            overflow: hidden !important;
                            page-break-before: avoid !important;
                            page-break-after: avoid !important;
                            page-break-inside: avoid !important;
                            break-inside: avoid !important;
                        }
                        .official-watermark-bg {
                            position: absolute !important;
                            top: 50% !important;
                            left: 50% !important;
                            transform: translate(-50%, -50%) !important;
                            pointer-events: none !important;
                            z-index: 0 !important;
                            opacity: 0.18 !important;
                            display: flex !important;
                            justify-content: center !important;
                            align-items: center !important;
                            width: 520px !important;
                            height: 520px !important;
                            background: transparent !important;
                            -webkit-print-color-adjust: exact !important;
                            print-color-adjust: exact !important;
                        }
                        .official-watermark-bg img.watermark-img {
                            width: 500px !important;
                            max-height: 500px !important;
                            object-fit: contain !important;
                            filter: grayscale(100%) brightness(0) !important;
                            background: transparent !important;
                        }
                        .official-watermark-bg svg.watermark-svg {
                            width: 500px !important;
                            height: 500px !important;
                            filter: grayscale(100%) brightness(0) !important;
                            background: transparent !important;
                        }
                        .official-emblem img {
                            max-height: 85px !important;
                            max-width: 280px !important;
                            object-fit: contain !important;
                            filter: grayscale(100%) brightness(0) !important;
                            display: block !important;
                            margin: 0 auto !important;
                            background: transparent !important;
                        }
                        .official-emblem svg {
                            width: 72px !important;
                            height: 72px !important;
                            filter: grayscale(100%) brightness(0) !important;
                            background: transparent !important;
                        }
                        .signer-info img {
                            max-height: 42px !important;
                            max-width: 170px !important;
                            filter: contrast(1.2) !important;
                            display: block !important;
                            margin: 0 0 2px auto !important;
                            background: transparent !important;
                        }
                        .official-auth-strip {
                            background: transparent !important;
                            border: 1px solid #000000 !important;
                            color: #000000 !important;
                            -webkit-print-color-adjust: exact !important;
                            print-color-adjust: exact !important;
                        }
                        .official-auth-strip * {
                            color: #000000 !important;
                            background: transparent !important;
                        }
                        .official-title-banner, .official-citizen-box, .official-verdict, .official-verdict-clean, .official-verdict-records, .official-convictions-table, .official-convictions-table th, .official-convictions-table td, .citizen-details-table td {
                            background: transparent !important;
                        }
                        .official-cert-top, .official-title-banner, .official-auth-strip, .official-cert-text, .official-citizen-box, .official-verdict, .official-legal-notice, .official-cert-bottom {
                            position: relative !important;
                            z-index: 1 !important;
                        }
                        @media print {
                            html, body {
                                padding: 0;
                            }
                        }
                    </style>
                </head>
                <body>
                    ${certElement.outerHTML}
                    <script>
                        function triggerPrint() {
                            try {
                                window.focus();
                                window.print();
                            } catch (e) {
                                console.error(e);
                            }
                        }
                        if (document.readyState === 'complete') {
                            setTimeout(triggerPrint, 500);
                        } else {
                            window.onload = function() {
                                setTimeout(triggerPrint, 500);
                            };
                        }
                    </script>
                </body>
                </html>
            `);
            printWindow.document.close();
        } catch (err) {
            console.warn('Erro ao abrir janela de impressão:', err);
            this.showToast('A iniciar impressão direta...', 'info');
            window.print();
        }
    }

    handleVerifyCertificate() {
        const codeInput = document.getElementById('verifyCodeInput').value.trim();
        const resultContainer = document.getElementById('verifyResultContainer');

        if (!codeInput) {
            this.showToast('Introduza um código de certidão!', 'warning');
            return;
        }

        const cert = this.data.certificates.find(c => c.code.toUpperCase() === codeInput.toUpperCase());
        
        if (!cert) {
            resultContainer.innerHTML = `
                <div class="panel-card" style="border-color:var(--danger); background:var(--danger-bg); margin-top:24px; text-align:center;">
                    <h3 style="color:var(--danger); margin-bottom:8px;">❌ CERTIDÃO INVÁLIDA OU INEXISTENTE</h3>
                    <p style="color:var(--text-main);">O código <strong>"${codeInput}"</strong> não corresponde a nenhuma certidão emitida na base de dados oficial.</p>
                </div>
            `;
            this.addAuditLog('Verificação de Certidão', 'N/A', `Tentativa de verificação falhada para o código: ${codeInput}`);
            return;
        }

        const isExpired = new Date(cert.expiryDate) < new Date();

        resultContainer.innerHTML = `
            <div class="panel-card" style="border-color:${isExpired ? 'var(--warning)' : 'var(--success)'}; margin-top:24px;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
                    <h3 style="color:${isExpired ? 'var(--warning)' : 'var(--success)'}; display:flex; align-items:center; gap:8px;">
                        ${isExpired ? '⚠️ CERTIDÃO EXPIRADA' : '✓ CERTIDÃO AUTÊNTICA E VÁLIDA'}
                    </h3>
                    <span class="badge ${isExpired ? 'badge-warning' : 'badge-success'}">${isExpired ? 'EXPIRADA' : 'VÁLIDA'}</span>
                </div>

                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:16px; font-size:0.9rem;">
                    <div><strong>Código de Autenticidade:</strong> <span class="mono" style="color:var(--gold-light);">${cert.code}</span></div>
                    <div><strong>Titular:</strong> ${cert.citizenName}</div>
                    <div><strong>NIF/BI:</strong> ${cert.citizenNif}</div>
                    <div><strong>Data de Emissão:</strong> ${cert.issueDate}</div>
                    <div><strong>Data de Validade:</strong> ${cert.expiryDate}</div>
                    <div><strong>Talão de Pagamento:</strong> <span class="mono">${cert.paymentReceipt || 'N/D'}</span></div>
                    <div><strong>Impresso Físico:</strong> <span class="mono">${cert.formNumber || 'N/D'}</span></div>
                    <div><strong>Situação Criminal:</strong> ${cert.hasRecords ? '<span style="color:var(--danger);">Com Registos</span>' : '<span style="color:var(--success);">Sem Registos (Nada Consta)</span>'}</div>
                </div>

                <div style="margin-top:20px; text-align:right;">
                    <button class="btn btn-secondary" onclick="app.quickShowCertByCode('${cert.code}')">
                        👁️ Visualizar Documento Completo
                    </button>
                </div>
            </div>
        `;

        this.addAuditLog('Verificação de Certidão', cert.citizenNif, `Certidão ${cert.code} verificada com sucesso. Status: ${isExpired ? 'EXPIRADA' : 'VÁLIDA'}`);
    }

    quickShowCertByCode(code) {
        const cert = this.data.certificates.find(c => c.code === code);
        if (!cert) return;
        const citizen = this.data.citizens.find(c => c.nif === cert.citizenNif) || {
            name: cert.citizenName,
            nif: cert.citizenNif,
            dob: "1990-01-01",
            birthPlace: "N/A",
            fatherName: "N/A",
            motherName: "N/A"
        };
        this.showCertificateModal(cert, citizen);
    }

    renderAuditLogs() {
        const tbody = document.getElementById('auditTableBody');
        if (!tbody) return;

        tbody.innerHTML = this.data.auditLogs.map(log => `
            <tr>
                <td class="mono" style="font-size:0.8rem; color:var(--text-muted);">${log.timestamp}</td>
                <td><span class="badge badge-info">${log.userRole}</span></td>
                <td><strong>${log.action}</strong></td>
                <td class="mono" style="color:var(--gold-light);">${log.targetNif}</td>
                <td style="font-size:0.85rem; color:var(--text-muted);">${log.detail}</td>
            </tr>
        `).join('');
    }

    addAuditLog(action, targetNif, detail) {
        const now = new Date();
        const timestamp = now.toISOString().replace('T', ' ').substring(0, 19);
        const userLabel = this.currentUser ? (this.currentUser.roleLabel || this.currentUser.role.toUpperCase()) : 'CONVIDADO';

        const log = {
            timestamp,
            userRole: userLabel,
            action,
            targetNif,
            detail
        };

        this.data.auditLogs.unshift(log);
        if (this.data.auditLogs.length > 50) this.data.auditLogs.pop(); // Max 50
        this.saveData();
    }

    openModal() {
        if (this.modalOverlay) this.modalOverlay.classList.add('active');
    }

    closeModal() {
        this.closeAllModals();
    }

    closeAllModals() {
        document.querySelectorAll('.modal-overlay').forEach(overlay => {
            overlay.classList.remove('active');
        });
    }

    showAlert(message, type = 'warning', title = null) {
        const overlay = document.getElementById('alertModalOverlay');
        const titleEl = document.getElementById('alertModalTitle');
        const iconEl = document.getElementById('alertModalIcon');
        const msgEl = document.getElementById('alertModalMessage');
        const headerEl = document.getElementById('alertModalHeader');
        const okBtn = document.getElementById('alertModalOkBtn');

        if (!overlay || !msgEl) {
            // Fallback caso os elementos não existam
            alert(message);
            return;
        }

        let icon = '🔔';
        let defaultTitle = 'Aviso Oficial';
        let headerBg = '#fffbeb';
        let borderColor = '#f59e0b';
        let titleColor = '#92400e';
        let btnBg = 'linear-gradient(135deg, #d97706, #b45309)';

        if (type === 'danger' || type === 'error') {
            icon = '⚠️';
            defaultTitle = 'Atenção / Erro';
            headerBg = '#fef2f2';
            borderColor = '#ef4444';
            titleColor = '#991b1b';
            btnBg = 'linear-gradient(135deg, #dc2626, #b91c1c)';
        } else if (type === 'success') {
            icon = '✓';
            defaultTitle = 'Operação Concluída com Sucesso';
            headerBg = '#f0fdf4';
            borderColor = '#22c55e';
            titleColor = '#166534';
            btnBg = 'linear-gradient(135deg, #16a34a, #15803d)';
        } else if (type === 'info') {
            icon = 'ℹ️';
            defaultTitle = 'Informação do Sistema';
            headerBg = '#f0f9ff';
            borderColor = '#0284c7';
            titleColor = '#075985';
            btnBg = 'linear-gradient(135deg, #0284c7, #0369a1)';
        }

        if (titleEl) {
            titleEl.textContent = title || defaultTitle;
            titleEl.style.color = titleColor;
        }
        if (iconEl) iconEl.textContent = icon;
        if (headerEl) {
            headerEl.style.background = headerBg;
            headerEl.style.borderBottomColor = borderColor;
        }
        if (okBtn) {
            okBtn.style.background = btnBg;
            okBtn.style.borderColor = borderColor;
        }

        msgEl.innerHTML = message;
        overlay.classList.add('active');

        // Dar foco no botão OK para fecho rápido via tecla Enter/Espaço
        setTimeout(() => {
            if (okBtn) okBtn.focus();
        }, 100);
    }

    closeAlertModal() {
        const overlay = document.getElementById('alertModalOverlay');
        if (overlay) overlay.classList.remove('active');
    }

    showToast(message, type = 'info', persistent = null) {
        // Alertas de aviso (warning) e de erro/atenção (danger) permanecem abertos com botão OK por padrão
        const shouldBePersistent = persistent !== null ? persistent : (type === 'warning' || type === 'danger');

        let container = document.getElementById('toastContainer');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toastContainer';
            container.className = 'toast-container';
            document.body.appendChild(container);
        }

        const toast = document.createElement('div');
        toast.className = `toast toast-${type}${shouldBePersistent ? ' toast-persistent' : ''}`;
        
        let icon = 'ℹ️';
        let title = 'Informação';
        if (type === 'success') {
            icon = '✓';
            title = 'Sucesso';
        } else if (type === 'danger') {
            icon = '⚠️';
            title = 'Atenção / Erro';
        } else if (type === 'warning') {
            icon = '🔔';
            title = 'Aviso Oficial';
        }

        toast.innerHTML = `
            <div class="toast-icon-box">${icon}</div>
            <div class="toast-content">
                <div class="toast-title">${title}</div>
                <div class="toast-message">${message}</div>
                ${shouldBePersistent ? `
                    <div style="margin-top:10px; display:flex; justify-content:flex-end;">
                        <button type="button" class="btn btn-primary toast-ok-btn" style="padding:4px 14px; font-size:0.8rem; font-weight:700; border-radius:4px; cursor:pointer;">
                            OK
                        </button>
                    </div>
                ` : ''}
            </div>
            <button type="button" class="toast-close-btn" aria-label="Fechar">&times;</button>
        `;

        const closeBtn = toast.querySelector('.toast-close-btn');
        if (closeBtn) {
            closeBtn.onclick = (e) => {
                e.stopPropagation();
                this.dismissToast(toast);
            };
        }

        const okBtn = toast.querySelector('.toast-ok-btn');
        if (okBtn) {
            okBtn.onclick = (e) => {
                e.stopPropagation();
                this.dismissToast(toast);
            };
        }

        if (!shouldBePersistent) {
            toast.onclick = () => this.dismissToast(toast);
        }

        container.appendChild(toast);

        // Se NÃO for persistente, desvanece após 4,5 segundos.
        // Se FOR persistente, permanece aberto indefinidamente até o utilizador carregar no botão OK ou no botão de fechar.
        if (!shouldBePersistent) {
            toast._dismissTimer = setTimeout(() => {
                this.dismissToast(toast);
            }, 4500);
        }
    }

    dismissToast(toast) {
        if (!toast || toast._isDismissing) return;
        toast._isDismissing = true;
        if (toast._dismissTimer) clearTimeout(toast._dismissTimer);
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(110%)';
        setTimeout(() => {
            if (toast.parentNode) toast.remove();
        }, 300);
    }

    // ==========================================
    // MÓDULO DE CADASTRO DO DIRETOR & ASSINATURA DIGITAL
    // ==========================================

    populateDirectorForm() {
        const dir = this.data.directorConfig || {};
        const dirNameInput = document.getElementById('dirName');
        const dirTitleInput = document.getElementById('dirTitle');
        const dirDeptInput = document.getElementById('dirDepartment');
        const dirDecreeInput = document.getElementById('dirDecree');
        const dirValidityInput = document.getElementById('dirCertValidityMonths');

        if (dirNameInput) dirNameInput.value = dir.name || '';
        if (dirTitleInput) dirTitleInput.value = dir.title || '';
        if (dirDeptInput) dirDeptInput.value = dir.department || '';
        if (dirDecreeInput) dirDecreeInput.value = dir.decree || '';
        if (dirValidityInput) dirValidityInput.value = String(dir.validityMonths || 3);

        const headerUrlInput = document.getElementById('headerEmblemUrl');
        if (headerUrlInput) headerUrlInput.value = dir.headerEmblem && !dir.headerEmblem.startsWith('data:') ? dir.headerEmblem : '';

        this.updateDirectorPreview();
    }

    updateDirectorPreview() {
        const nameVal = document.getElementById('dirName')?.value || this.data.directorConfig?.name || 'Dr. Mamadu Aliù Djaló';

        const pName = document.getElementById('previewDirName');
        const pTitle = document.getElementById('previewDirTitle');
        const pSigContainer = document.getElementById('previewSigImageContainer');

        if (pName) pName.textContent = nameVal;
        if (pTitle) pTitle.textContent = 'O Diretor';

        if (pSigContainer) {
            const sigImg = this.data.directorConfig?.signatureImage;
            if (sigImg) {
                pSigContainer.innerHTML = `<img src="${sigImg}" alt="Assinatura Digital" style="max-height:42px; max-width:160px; filter:contrast(1.2); display:block;">`;
            } else {
                pSigContainer.innerHTML = `<span style="font-family:'Times New Roman', serif; font-style:italic; font-size:1.1rem; color:#0f172a; text-decoration:underline;">${nameVal}</span>`;
            }
        }

        this.updateMainHeaderEmblem();
    }

    handleDirectorSignatureFile(event) {
        const file = event.target.files[0];
        if (!file) return;

        if (file.size > 2 * 1024 * 1024) {
            this.showToast('O ficheiro de imagem não pode exceder 2MB!', 'warning');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            if (!this.data.directorConfig) this.data.directorConfig = {};
            this.data.directorConfig.signatureImage = e.target.result;
            this.updateDirectorPreview();
            this.showToast('Imagem da assinatura digital carregada com sucesso!', 'success');
        };
        reader.readAsDataURL(file);
    }

    clearDirectorSignature() {
        if (!this.data.directorConfig) this.data.directorConfig = {};
        this.data.directorConfig.signatureImage = "";
        this.clearSignatureCanvas();
        this.updateDirectorPreview();
        this.showToast('Assinatura digital removida.', 'info');
    }

    initSignatureCanvas() {
        const canvas = document.getElementById('signatureCanvas');
        if (!canvas || canvas.dataset.initialized === 'true') return;
        canvas.dataset.initialized = 'true';

        const ctx = canvas.getContext('2d');
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        let isDrawing = false;
        let lastX = 0;
        let lastY = 0;

        const getPos = (e) => {
            const rect = canvas.getBoundingClientRect();
            const clientX = e.touches ? e.touches[0].clientX : e.clientX;
            const clientY = e.touches ? e.touches[0].clientY : e.clientY;
            return {
                x: (clientX - rect.left) * (canvas.width / rect.width),
                y: (clientY - rect.top) * (canvas.height / rect.height)
            };
        };

        const startDrawing = (e) => {
            e.preventDefault();
            isDrawing = true;
            const pos = getPos(e);
            lastX = pos.x;
            lastY = pos.y;
        };

        const draw = (e) => {
            if (!isDrawing) return;
            e.preventDefault();
            const pos = getPos(e);
            ctx.beginPath();
            ctx.moveTo(lastX, lastY);
            ctx.lineTo(pos.x, pos.y);
            ctx.stroke();
            lastX = pos.x;
            lastY = pos.y;
        };

        const stopDrawing = (e) => {
            if (!isDrawing) return;
            isDrawing = false;

            // Salvar desenho do canvas como DataURL para a assinatura
            if (!this.data.directorConfig) this.data.directorConfig = {};
            this.data.directorConfig.signatureImage = canvas.toDataURL('image/png');
            this.updateDirectorPreview();
        };

        canvas.addEventListener('mousedown', startDrawing);
        canvas.addEventListener('mousemove', draw);
        canvas.addEventListener('mouseup', stopDrawing);
        canvas.addEventListener('mouseleave', stopDrawing);

        canvas.addEventListener('touchstart', startDrawing, { passive: false });
        canvas.addEventListener('touchmove', draw, { passive: false });
        canvas.addEventListener('touchend', stopDrawing);
    }

    clearSignatureCanvas() {
        const canvas = document.getElementById('signatureCanvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    handleSaveDirector(event) {
        event.preventDefault();
        const form = event.target;
        const formData = new FormData(form);

        if (!this.data.directorConfig) this.data.directorConfig = {};

        this.data.directorConfig.name = formData.get('name').trim();
        this.data.directorConfig.title = formData.get('title').trim();
        this.data.directorConfig.department = formData.get('department').trim();
        this.data.directorConfig.decree = formData.get('decree').trim();
        this.data.directorConfig.validityMonths = parseInt(formData.get('validityMonths') || '3', 10);
        this.data.directorConfig.updatedAt = new Date().toISOString().split('T')[0];

        this.saveData();
        this.updateDirectorPreview();

        this.addAuditLog('Atualização do Cadastro do Diretor', 'N/A', `Atualizados os dados, validade padrão (${this.data.directorConfig.validityMonths} meses) e a assinatura digital do Diretor (${this.data.directorConfig.name}).`);
        this.showToast('Cadastro do Diretor e Assinatura Digital guardados com sucesso!', 'success');
    }

    getHeaderEmblemHtml(isWatermark = false) {
        const customEmblem = this.data.directorConfig?.headerEmblem;
        if (isWatermark) {
            if (customEmblem) {
                return `<img src="${customEmblem}" alt="Marca de Água" class="watermark-img">`;
            }
            return `
                <svg width="500" height="500" viewBox="0 0 100 100" fill="#000000" class="watermark-svg">
                    <rect x="5" y="5" width="30" height="90" fill="#000000"/>
                    <rect x="35" y="5" width="60" height="45" fill="#000000" opacity="0.85"/>
                    <rect x="35" y="50" width="60" height="45" fill="#000000" opacity="0.65"/>
                    <polygon points="20,35 23,45 33,45 25,51 28,61 20,55 12,61 15,51 7,45 17,45" fill="#ffffff"/>
                </svg>
            `;
        }

        if (customEmblem) {
            return `<img src="${customEmblem}" alt="Brasão / Logótipo Oficial" style="max-height:85px; max-width:280px; object-fit:contain; display:block; margin:0 auto; filter:grayscale(100%) brightness(0);">`;
        }
        return `
            <svg width="72" height="72" viewBox="0 0 100 100" fill="#000000">
                <rect x="5" y="5" width="30" height="90" fill="#000000"/>
                <rect x="35" y="5" width="60" height="45" fill="#000000" opacity="0.85"/>
                <rect x="35" y="50" width="60" height="45" fill="#000000" opacity="0.65"/>
                <polygon points="20,35 23,45 33,45 25,51 28,61 20,55 12,61 15,51 7,45 17,45" fill="#ffffff"/>
            </svg>
        `;
    }

    handleHeaderEmblemFile(event) {
        const file = event.target.files[0];
        if (!file) return;

        if (file.size > 2 * 1024 * 1024) {
            this.showToast('A imagem do cabeçalho não pode exceder 2MB!', 'warning');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            if (!this.data.directorConfig) this.data.directorConfig = {};
            this.data.directorConfig.headerEmblem = e.target.result;
            const urlInput = document.getElementById('headerEmblemUrl');
            if (urlInput) urlInput.value = '';
            this.saveData();
            this.updateDirectorPreview();
            this.showToast('Nova imagem do cabeçalho carregada com sucesso!', 'success');
        };
        reader.readAsDataURL(file);
    }

    handleHeaderEmblemUrl(event) {
        const url = event.target.value.trim();
        if (!this.data.directorConfig) this.data.directorConfig = {};
        this.data.directorConfig.headerEmblem = url;
        this.saveData();
        this.updateDirectorPreview();
        if (url) {
            this.showToast('URL da imagem do cabeçalho atualizado!', 'success');
        } else {
            this.showToast('Imagem do cabeçalho restaurada para o padrão.', 'info');
        }
    }

    resetHeaderEmblem() {
        if (!this.data.directorConfig) this.data.directorConfig = {};
        this.data.directorConfig.headerEmblem = "";
        const urlInput = document.getElementById('headerEmblemUrl');
        if (urlInput) urlInput.value = '';
        this.saveData();
        this.updateDirectorPreview();
        this.showToast('Brasão padrão da República da Guiné-Bissau restaurado!', 'info');
    }

    updateMainHeaderEmblem() {
        const emblemContainer = document.getElementById('mainHeaderEmblemContainer');
        const sidebarEmblem = document.getElementById('sidebarEmblemContainer');
        const dirPreview = document.getElementById('directorHeaderEmblemPreview');
        const customEmblem = this.data.directorConfig?.headerEmblem;

        let mainHtml = '';
        let sidebarHtml = '';
        let previewHtml = '';

        if (customEmblem && customEmblem.trim() !== '') {
            mainHtml = `<img src="${customEmblem}" alt="Brasão / Logótipo Oficial" onerror="this.onerror=null; app.handleHeaderEmblemError();">`;
            sidebarHtml = `<img src="${customEmblem}" alt="Brasão Oficial" onerror="this.onerror=null; app.handleHeaderEmblemError();">`;
            previewHtml = `
                <img src="${customEmblem}" alt="Imagem do Cabeçalho" style="max-height:48px; max-width:80px; object-fit:contain; border:1px solid #cbd5e1; border-radius:6px; background:#fff; padding:2px;">
                <div>
                    <div style="font-weight:700; color:#0f172a; font-size:0.85rem;">Imagem Personalizada Ativa</div>
                    <div style="font-size:0.75rem; color:#059669; font-weight:600;">✓ A ser exibida no Painel Principal, Barra Lateral e Certidões</div>
                </div>
            `;
        } else {
            const svgEmblem = `
                <svg viewBox="0 0 100 100" width="38" height="38" style="display:block;">
                    <defs>
                        <linearGradient id="gbGoldGradDyn" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stop-color="#f59e0b"/>
                            <stop offset="100%" stop-color="#b45309"/>
                        </linearGradient>
                    </defs>
                    <circle cx="50" cy="50" r="46" fill="#ce1126" stroke="url(#gbGoldGradDyn)" stroke-width="2.5"/>
                    <path d="M 50 8 A 42 42 0 0 1 92 50 L 50 50 Z" fill="#fcd116"/>
                    <path d="M 92 50 A 42 42 0 0 1 50 92 L 50 50 Z" fill="#009e49"/>
                    <polygon points="50,23 55,38 71,38 58,48 63,63 50,53 37,63 42,48 29,38 45,38" fill="#0f172a" stroke="#fcd116" stroke-width="0.8"/>
                    <path d="M 38 80 Q 50 73 62 80 Q 50 89 38 80 Z" fill="url(#gbGoldGradDyn)"/>
                    <circle cx="50" cy="50" r="46.5" fill="none" stroke="#fcd116" stroke-width="1.5" stroke-dasharray="2,2"/>
                </svg>
            `;
            const svgSidebar = `
                <svg viewBox="0 0 100 100" width="30" height="30" style="display:block;">
                    <circle cx="50" cy="50" r="46" fill="#ce1126" stroke="#fcd116" stroke-width="2.5"/>
                    <path d="M 50 8 A 42 42 0 0 1 92 50 L 50 50 Z" fill="#fcd116"/>
                    <path d="M 92 50 A 42 42 0 0 1 50 92 L 50 50 Z" fill="#009e49"/>
                    <polygon points="50,23 55,38 71,38 58,48 63,63 50,53 37,63 42,48 29,38 45,38" fill="#0f172a" stroke="#fcd116" stroke-width="0.8"/>
                </svg>
            `;
            mainHtml = svgEmblem;
            sidebarHtml = svgSidebar;
            previewHtml = `
                <div style="width:44px; height:44px; display:flex; align-items:center; justify-content:center; background:linear-gradient(135deg, rgba(217, 119, 6, 0.12), rgba(37, 99, 235, 0.1)); border:1.5px solid var(--border-gold); border-radius:10px;">
                    ${svgSidebar}
                </div>
                <div>
                    <div style="font-weight:700; color:#0f172a; font-size:0.85rem;">Emblema Oficial Padrão da República</div>
                    <div style="font-size:0.75rem; color:var(--text-muted);">Brasão da Guiné-Bissau com Estrela Negra de África</div>
                </div>
            `;
        }

        if (emblemContainer) emblemContainer.innerHTML = mainHtml;
        if (sidebarEmblem) sidebarEmblem.innerHTML = sidebarHtml;
        if (dirPreview) dirPreview.innerHTML = previewHtml;
    }

    handleHeaderEmblemError() {
        if (!this.data.directorConfig) this.data.directorConfig = {};
        this.data.directorConfig.headerEmblem = "";
        this.saveData();
        this.updateMainHeaderEmblem();
        this.showToast('A imagem externa do cabeçalho falhou ao carregar. Brasão oficial restaurado.', 'warning');
    }
}

// Inicialização Global Segura da Aplicação
var app = null;

function initApp() {
    if (!window.app) {
        try {
            window.app = new CriminalRecordSystem();
            app = window.app;
        } catch (e) {
            console.error("Erro ao instanciar CriminalRecordSystem, a restaurar base de dados limpa:", e);
            try {
                localStorage.removeItem('registo_criminal_db_gb');
                localStorage.removeItem('registo_criminal_currentUser');
                window.app = new CriminalRecordSystem();
                app = window.app;
            } catch (err) {
                console.error("Erro fatal ao inicializar:", err);
            }
        }
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}
