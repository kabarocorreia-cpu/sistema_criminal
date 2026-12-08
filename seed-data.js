// seed-data.js - Base de Dados Inicial do Sistema de Registo Criminal da República da Guiné-Bissau

const INITIAL_DATA = {
    citizens: [
        {
            id: "CIT-001",
            nif: "BI 142098/GB",
            name: "Bacar Sanhá",
            dob: "1987-05-14",
            gender: "Masculino",
            fatherName: "Malam Sanhá",
            motherName: "Fatumata Djau",
            maritalStatus: "Casado",
            nationality: "Guineense",
            birthPlace: "Bissau",
            photo: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&h=200&q=80",
            address: "Bairro de Sintra, Casa Nº 45, Bissau",
            records: [
                {
                    recordId: "REC-2023-0192",
                    processNumber: "Proc. 420/23.8TBIS",
                    court: "Tribunal Setorial de Bissau - 2ª Secção Criminal",
                    crimeType: "Fraude Financeira e Burla Qualificada",
                    category: "Crimes Económicos",
                    sentenceDate: "2023-06-15",
                    expectedEndDate: "2025-06-15",
                    extinctionDate: "2025-06-15",
                    penalty: "2 anos de prisão suspensa e indemnização de 1.500.000 FCFA",
                    status: "Cumpriu", // Cumpriu, Em Aberto, Extinta, Reabilitado
                    rehabilitated: true,
                    rehabilitationDate: "2025-06-15",
                    notes: "Cumprido o período de suspensão sem novas infrações. Reabilitação concedida por sentença judicial."
                }
            ]
        },
        {
            id: "CIT-002",
            nif: "BI 289145/GB",
            name: "Aminata Mane",
            dob: "1994-10-20",
            gender: "Feminino",
            fatherName: "Braima Mane",
            motherName: "Aissato Baldé",
            maritalStatus: "Solteira",
            nationality: "Guineense",
            birthPlace: "Bafatá",
            photo: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&h=200&q=80",
            address: "Bairro de Caracol, Bissau",
            records: [] // Ficha Criminal Limpa ("Nada Consta")
        },
        {
            id: "CIT-003",
            nif: "BI 091823/GB",
            name: "Domingos Na Bitchita",
            dob: "1980-03-11",
            gender: "Masculino",
            fatherName: "Tcherno Na Bitchita",
            motherName: "N`Tchafna Nhaga",
            maritalStatus: "Divorciado",
            nationality: "Guineense",
            birthPlace: "Cacheu",
            photo: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&h=200&q=80",
            address: "Zona Comercial de Cacheu, Casa 12",
            records: [
                {
                    recordId: "REC-2024-0881",
                    processNumber: "Proc. 191/24.4TBAF",
                    court: "Tribunal Regional de Bafatá",
                    crimeType: "Condução Perigosa e Desobediência à Autoridade",
                    category: "Crimes Rodoviários",
                    sentenceDate: "2024-03-10",
                    expectedEndDate: "2026-11-10",
                    extinctionDate: "2026-11-10",
                    penalty: "120 dias de multa a 5.000 FCFA/dia e inibição de conduzir por 6 meses",
                    status: "Em Aberto",
                    rehabilitated: false,
                    rehabilitationDate: null,
                    notes: "Inibição de condução ativa até Novembro de 2026."
                }
            ]
        },
        {
            id: "CIT-004",
            nif: "BI 319284/GB",
            name: "Binta Djalo",
            dob: "1997-07-04",
            gender: "Feminino",
            fatherName: "Samba Djalo",
            motherName: "Mariama Cissé",
            maritalStatus: "Solteira",
            nationality: "Guineense",
            birthPlace: "Gabú",
            photo: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=200&h=200&q=80",
            address: "Bairro de Ajuda, Bissau",
            records: [] // Limpo
        },
        {
            id: "CIT-005",
            nif: "BI 056123/GB",
            name: "Sene Cassamá",
            dob: "1989-12-02",
            gender: "Masculino",
            fatherName: "Fodé Cassamá",
            motherName: "Adama Sow",
            maritalStatus: "Casado",
            nationality: "Guineense",
            birthPlace: "Bissau",
            photo: "https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=200&h=200&q=80",
            address: "Bairro de Pesqueiro, Bissau",
            records: [
                {
                    recordId: "REC-2025-1104",
                    processNumber: "Proc. 350/25.1TBIS",
                    court: "Tribunal Setorial de Bissau - 1ª Secção Penal",
                    crimeType: "Falsificação de Documentos de Identificação",
                    category: "Crimes Contra a Fé Pública",
                    sentenceDate: "2025-01-14",
                    expectedEndDate: "2028-01-14",
                    extinctionDate: "2028-01-14",
                    penalty: "3 anos de prisão efetiva",
                    status: "Em Aberto",
                    rehabilitated: false,
                    rehabilitationDate: null,
                    notes: "Em cumprimento de pena no Estabelecimento Prisional de Mansoa. Alerta ativo."
                }
            ]
        },
        {
            id: "CIT-006",
            nif: "BI 481920/GB",
            name: "Malam Indjai",
            dob: "1992-04-18",
            gender: "Masculino",
            fatherName: "Suleimane Indjai",
            motherName: "Kiatou Baldé",
            maritalStatus: "Solteiro",
            nationality: "Guineense",
            birthPlace: "Farim",
            photo: "", // Fotografia não disponível
            address: "Bairro de Bandim, Bissau",
            records: [] // Ficha Limpa
        }
    ],

    certRequests: [
        {
            requestId: "PED-2026-0089",
            citizenNif: "BI 319284/GB",
            citizenName: "Binta Djalo",
            purpose: "Candidatura a Concurso Público (Ministério da Saúde)",
            paymentReceipt: "TAL-2026-1049",
            formNumber: "IMP-081924",
            requestDate: "2026-08-04 16:20",
            requestedBy: "Próprio Titular",
            status: "ANULADO",
            urgency: "Normal",
            notes: "Pedido de certidão anulado."
        },
        {
            requestId: "PED-2026-0074",
            citizenNif: "BI 091823/GB",
            citizenName: "Domingos Na Bitchita",
            purpose: "Renovação de Carta de Condução Profissional",
            paymentReceipt: "TAL-2026-2085",
            formNumber: "IMP-092831",
            requestDate: "2026-08-04 14:05",
            requestedBy: "Procurador / Mandatário",
            status: "PENDENTE",
            urgency: "Urgente",
            notes: "Requerimento entregue com procuração e cópia de documento."
        }
    ],

    certificates: [
        {
            code: "RC-2026-9841-A9F2",
            citizenNif: "BI 289145/GB",
            citizenName: "Aminata Mane",
            purpose: "Fins de Emprego (Função Pública)",
            paymentReceipt: "TAL-2026-0041",
            formNumber: "IMP-001928",
            issueDate: "2026-08-01",
            expiryDate: "2026-11-01",
            validityMonths: 3,
            hasRecords: false,
            issuedBy: "Direção-Geral da Administração da Justiça - Direção de Serviço de Estatística Judiciária e Identificação Criminal",
            status: "VÁLIDA"
        },
        {
            code: "RC-2026-4412-B8E5",
            citizenNif: "BI 142098/GB",
            citizenName: "Bacar Sanhá",
            purpose: "Pedido de Visto / Viagem",
            paymentReceipt: "TAL-2026-0098",
            formNumber: "IMP-002471",
            issueDate: "2026-07-15",
            expiryDate: "2026-10-15",
            validityMonths: 3,
            hasRecords: false,
            issuedBy: "Direção-Geral da Administração da Justiça - Direção de Serviço de Estatística Judiciária e Identificação Criminal",
            status: "VÁLIDA"
        }
    ],

    auditLogs: [
        {
            timestamp: "2026-08-04 14:30:10",
            userRole: "Operador Judicial / Tribunal",
            action: "Emissão de Certidão",
            targetNif: "BI 289145/GB",
            detail: "Certidão emitida para Aminata Mane: Código RC-2026-9841-A9F2"
        },
        {
            timestamp: "2026-08-04 11:15:42",
            userRole: "Força Policial / Segurança",
            action: "Consulta de Antecedentes",
            targetNif: "BI 056123/GB",
            detail: "Consulta de fiscalização no terreno (Bissau). Alerta de pena em aberto confirmado."
        },
        {
            timestamp: "2026-08-03 16:50:00",
            userRole: "Operador Judicial / Tribunal",
            action: "Registo de Condenação",
            targetNif: "BI 056123/GB",
            detail: "Lançamento do Proc. 350/25.1TBIS - Falsificação de Documentos."
        }
    ],

    systemUsers: [
        {
            id: "USR-001",
            username: "admin",
            password: "123",
            name: "Dra. Maria Odete Semedo",
            role: "admin",
            roleLabel: "Administrador de Sistema",
            department: "Ministério da Justiça e dos Direitos Humanos - Bissau",
            avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=200&h=200&q=80"
        },
        {
            id: "USR-002",
            username: "atendimento.pedidos",
            password: "123",
            name: "Dra. Binta Djalo",
            role: "operator_requests",
            roleLabel: "Operador de Atendimento e Instrução de Pedidos",
            department: "Serviço de Atendimento e Instrução do Registo Criminal",
            avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=200&h=200&q=80"
        },
        {
            id: "USR-003",
            username: "balcao.impressao",
            password: "123",
            name: "Sr. Lansana Camará",
            role: "operator_printing",
            roleLabel: "Operador de Balcão e Impressão de Certidões",
            department: "Balcão Único de Emissão e Entrega de Documentos",
            avatar: "https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=200&h=200&q=80"
        },
        {
            id: "USR-004",
            username: "juiz.silva",
            password: "123",
            name: "Dr. Mamadu Lamine Djalo",
            role: "judicial",
            roleLabel: "Operador Judicial / Tribunal",
            department: "Tribunal Setorial de Bissau - 1ª Secção Penal",
            avatar: "https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=200&h=200&q=80"
        },
        {
            id: "USR-006",
            username: "agente.santos",
            password: "123",
            name: "Comissário Serifo Baldé",
            role: "police",
            roleLabel: "Força Policial / Segurança",
            department: "Polícia Judiciária (PJ) - Guiné-Bissau",
            avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&h=200&q=80"
        }
    ],

    directorConfig: {
        name: "Dr. Mamadu Aliù Djaló",
        title: "O Diretor de Serviço de Estatística Judiciária e Identificação Criminal",
        department: "Direção-Geral da Administração da Justiça - DSEJIC",
        decree: "Despacho N.º 48/MJDH/2024",
        signatureImage: "",
        headerEmblem: "",
        sealText: "REPÚBLICA DA GUINÉ-BISSAU ★ MINISTÉRIO DA JUSTIÇA ★ REGISTO CRIMINAL AUTÊNTICO",
        validityMonths: 3,
        updatedAt: "2026-08-12"
    }
};
