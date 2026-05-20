const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// Création / Connexion à la base de données SQLite locale
const dbPath = path.resolve(__dirname, 'tchad_dossiers.db');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Erreur lors de la connexion à la base de données SQLite:', err.message);
    } else {
        console.log('Connecté à la base de données SQLite locale.');
        initDb();
    }
});

// Initialisation des tables
function initDb() {
    db.serialize(() => {
        // Table des dossiers
        db.run(`CREATE TABLE IF NOT EXISTS dossiers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reference TEXT UNIQUE NOT NULL,
            nom TEXT NOT NULL,
            prenom TEXT NOT NULL,
            sujet TEXT NOT NULL,
            cible TEXT,
            secteur TEXT DEFAULT 'Général',
            status TEXT DEFAULT 'recue',
            dateCreation DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);

        // Table des étapes d'avancement
        db.run(`CREATE TABLE IF NOT EXISTS etapes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nom TEXT UNIQUE NOT NULL,
            description TEXT,
            ordre INTEGER DEFAULT 0
        )`);

        // Table des Rôles
        db.run(`CREATE TABLE IF NOT EXISTS roles (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nom TEXT UNIQUE NOT NULL,
            description TEXT
        )`);

        // Table des Permissions
        db.run(`CREATE TABLE IF NOT EXISTS permissions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nom TEXT UNIQUE NOT NULL,
            module TEXT
        )`);

        // Table de liaison Rôles <-> Permissions
        db.run(`CREATE TABLE IF NOT EXISTS role_permissions (
            role_id INTEGER,
            permission_id INTEGER,
            PRIMARY KEY(role_id, permission_id),
            FOREIGN KEY(role_id) REFERENCES roles(id) ON DELETE CASCADE,
            FOREIGN KEY(permission_id) REFERENCES permissions(id) ON DELETE CASCADE
        )`);

        // Table des Services
        db.run(`CREATE TABLE IF NOT EXISTS services (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nom TEXT UNIQUE NOT NULL,
            description TEXT
        )`);

        // Table de liaison Services <-> Etapes
        db.run(`CREATE TABLE IF NOT EXISTS service_etapes (
            service_id INTEGER,
            etape_id INTEGER,
            PRIMARY KEY(service_id, etape_id),
            FOREIGN KEY(service_id) REFERENCES services(id) ON DELETE CASCADE,
            FOREIGN KEY(etape_id) REFERENCES etapes(id) ON DELETE CASCADE
        )`);

        // Table de liaison Etapes <-> Roles (Quels rôles gèrent quelle étape)
        db.run(`CREATE TABLE IF NOT EXISTS etape_roles (
            etape_id INTEGER,
            role_id INTEGER,
            PRIMARY KEY(etape_id, role_id),
            FOREIGN KEY(etape_id) REFERENCES etapes(id) ON DELETE CASCADE,
            FOREIGN KEY(role_id) REFERENCES roles(id) ON DELETE CASCADE
        )`);

        // Table des Utilisateurs
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            role_id INTEGER,
            FOREIGN KEY(role_id) REFERENCES roles(id) ON DELETE SET NULL
        )`);

        console.log("Tables de la base de données prêtes.");
        
        // Seed initial admin user if empty
        db.get("SELECT COUNT(*) as count FROM users", [], (err, row) => {
            if (row && row.count === 0) {
                db.run(`INSERT INTO users (username, password, role_id) VALUES ('admin', 'admin', NULL)`);
                console.log("Compte administrateur par défaut créé (admin/admin)");
            }
        });

        seedData();
    });
}

// Données fictives (Mock) pour tester l'API directement
function seedData() {
    const checkQuery = "SELECT count(*) as count FROM dossiers";
    db.get(checkQuery, [], (err, row) => {
        if (!err && row.count === 0) {
            console.log("Insertion d'un dossier de test (CNC-2026-ABCD)...");
            const insertStmt = db.prepare(`INSERT INTO dossiers (reference, nom, prenom, sujet, cible, secteur, status) VALUES (?, ?, ?, ?, ?, ?, ?)`);
            insertStmt.run("CNC-2026-ABCD", "Amadou", "Diallo", "Entente illicite sur les prix", "Telecom Tchad", "Télécommunications", "en_cours");
            insertStmt.finalize();
        }
    });
}

// Fonction pour récupérer un dossier par sa référence
const getDossierByReference = (reference) => {
    return new Promise((resolve, reject) => {
        const query = "SELECT * FROM dossiers WHERE reference = ?";
        db.get(query, [reference], (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
};

// Fonction pour récupérer TOUS les dossiers (pour le tableau de bord)
const getAllDossiers = () => {
    return new Promise((resolve, reject) => {
        const query = "SELECT * FROM dossiers ORDER BY dateCreation DESC";
        db.all(query, [], (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
};

// Fonction pour créer un dossier
const createDossier = (data) => {
    return new Promise((resolve, reject) => {
        const { reference, nom, prenom, sujet, cible, secteur } = data;
        const query = `INSERT INTO dossiers (reference, nom, prenom, sujet, cible, secteur) VALUES (?, ?, ?, ?, ?, ?)`;
        db.run(query, [reference, nom, prenom, sujet, cible, secteur || 'Général'], function(err) {
            if (err) reject(err);
            else resolve({ id: this.lastID, ...data, status: 'recue' });
        });
    });
};

// Fonction pour mettre à jour le statut
const updateDossierStatus = (reference, status) => {
    return new Promise((resolve, reject) => {
        const query = "UPDATE dossiers SET status = ? WHERE reference = ?";
        db.run(query, [status, reference], function(err) {
            if (err) reject(err);
            else resolve({ changes: this.changes });
        });
    });
};

// --- Méthodes Génériques pour (Etapes, Roles, Permissions, Services, Users) ---
const getAllFromTable = (table) => {
    // Liste des tables autorisées pour des raisons de sécurité
    const allowedTables = ['etapes', 'roles', 'permissions', 'services', 'users'];
    if (!allowedTables.includes(table)) return Promise.reject("Table non autorisée");
    
    return new Promise((resolve, reject) => {
        // Ne pas renvoyer les mots de passe pour users
        const query = table === 'users' ? `SELECT id, username, role_id FROM users` : `SELECT * FROM ${table}`;
        db.all(query, [], (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
};

const insertIntoTable = (table, data) => {
    const allowedTables = ['etapes', 'roles', 'permissions', 'services', 'users'];
    if (!allowedTables.includes(table)) return Promise.reject("Table non autorisée");

    return new Promise((resolve, reject) => {
        const keys = Object.keys(data).join(', ');
        const placeholders = Object.keys(data).map(() => '?').join(', ');
        const values = Object.values(data);
        
        db.run(`INSERT INTO ${table} (${keys}) VALUES (${placeholders})`, values, function(err) {
            if (err) reject(err);
            else resolve({ id: this.lastID, ...data });
        });
    });
};

const assignPermissionsToRole = (roleId, permissionIds) => {
    return new Promise((resolve, reject) => {
        db.serialize(() => {
            db.run(`DELETE FROM role_permissions WHERE role_id = ?`, [roleId]);
            if (permissionIds && permissionIds.length > 0) {
                const stmt = db.prepare(`INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)`);
                permissionIds.forEach(pId => stmt.run([roleId, pId]));
                stmt.finalize();
            }
            resolve({ success: true });
        });
    });
};

const getPermissionsForRole = (roleId) => {
    return new Promise((resolve, reject) => {
        db.all(`SELECT permission_id FROM role_permissions WHERE role_id = ?`, [roleId], (err, rows) => {
            if (err) reject(err);
            else resolve(rows.map(r => r.permission_id));
        });
    });
};

const assignEtapesToService = (serviceId, etapeIds) => {
    return new Promise((resolve, reject) => {
        db.serialize(() => {
            db.run(`DELETE FROM service_etapes WHERE service_id = ?`, [serviceId]);
            if (etapeIds && etapeIds.length > 0) {
                const stmt = db.prepare(`INSERT INTO service_etapes (service_id, etape_id) VALUES (?, ?)`);
                etapeIds.forEach(eId => stmt.run([serviceId, eId]));
                stmt.finalize();
            }
            resolve({ success: true });
        });
    });
};

const getEtapesForService = (serviceId) => {
    return new Promise((resolve, reject) => {
        db.all(`SELECT etape_id FROM service_etapes WHERE service_id = ?`, [serviceId], (err, rows) => {
            if (err) reject(err);
            else resolve(rows.map(r => r.etape_id));
        });
    });
};

const assignRolesToEtape = (etapeId, roleIds) => {
    return new Promise((resolve, reject) => {
        db.serialize(() => {
            db.run(`DELETE FROM etape_roles WHERE etape_id = ?`, [etapeId]);
            if (roleIds && roleIds.length > 0) {
                const stmt = db.prepare(`INSERT INTO etape_roles (etape_id, role_id) VALUES (?, ?)`);
                roleIds.forEach(rId => stmt.run([etapeId, rId]));
                stmt.finalize();
            }
            resolve({ success: true });
        });
    });
};

const getRolesForEtape = (etapeId) => {
    return new Promise((resolve, reject) => {
        db.all(`SELECT role_id FROM etape_roles WHERE etape_id = ?`, [etapeId], (err, rows) => {
            if (err) reject(err);
            else resolve(rows.map(r => r.role_id));
        });
    });
};

const authenticateUser = (username, password) => {
    return new Promise((resolve, reject) => {
        db.get(`SELECT u.*, r.nom as role_name FROM users u LEFT JOIN roles r ON u.role_id = r.id WHERE u.username = ? AND u.password = ?`, [username, password], (err, user) => {
            if (err) reject(err);
            else if (!user) reject(new Error("Identifiants incorrects"));
            else resolve(user);
        });
    });
};

module.exports = {
    db,
    getDossierByReference,
    getAllDossiers,
    createDossier,
    updateDossierStatus,
    getAllFromTable,
    insertIntoTable,
    assignPermissionsToRole,
    getPermissionsForRole,
    assignEtapesToService,
    getEtapesForService,
    assignRolesToEtape,
    getRolesForEtape,
    authenticateUser
};
