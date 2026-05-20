require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { getDossierByReference, createDossier, updateDossierStatus, getAllDossiers, getAllFromTable, insertIntoTable, assignPermissionsToRole, getPermissionsForRole, assignEtapesToService, getEtapesForService, assignRolesToEtape, getRolesForEtape, authenticateUser } = require('./db');

const app = express();
const PORT = 5010; // Forcé sur 5010 pour éviter le conflit avec ccn-backend (5010)

// Middlewares
app.use(cors()); // Permet à cnc-connect-hub d'interroger cette API
app.use(express.json());

// Interface Web (Tableau de bord)
app.use(express.static(path.join(__dirname, 'public')));

// --- ROUTES ---

// 1. Point de santé de l'API Externe
app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'tchad-service-api', timestamp: new Date() });
});

// 2. GET : Récupérer TOUS les dossiers (pour le tableau de bord web)
app.get('/v1/dossiers', async (req, res) => {
    try {
        const dossiers = await getAllDossiers();
        res.json(dossiers);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Erreur serveur lors de la récupération des dossiers." });
    }
});

// 3. GET : Récupérer un dossier par sa référence (API publique utilisée par CNC)
app.get('/v1/dossiers/:reference', async (req, res) => {
    try {
        const ref = req.params.reference;
        const dossier = await getDossierByReference(ref);

        if (!dossier) {
            return res.status(404).json({ error: "Dossier introuvable." });
        }

        res.json(dossier);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Erreur serveur lors de la récupération." });
    }
});

// 3. POST : Créer un nouveau dossier (API administrative / interne)
app.post('/v1/dossiers', async (req, res) => {
    try {
        const { reference, nom, prenom, sujet, cible, secteur } = req.body;

        if (!reference || !nom || !prenom || !sujet) {
            return res.status(400).json({ error: "Les champs reference, nom, prenom, et sujet sont obligatoires." });
        }

        const newDossier = await createDossier(req.body);
        res.status(201).json({ message: "Dossier créé avec succès.", dossier: newDossier });
    } catch (err) {
        if (err.message.includes('UNIQUE constraint failed')) {
            return res.status(409).json({ error: "Cette référence existe déjà." });
        }
        console.error(err);
        res.status(500).json({ error: "Erreur lors de la création du dossier." });
    }
});

// 4. PUT : Mettre à jour le statut d'un dossier (ex: 'recue', 'en_cours', 'traite')
app.put('/v1/dossiers/:reference/statut', async (req, res) => {
    try {
        const ref = req.params.reference;
        const { status } = req.body;

        if (!status) {
            return res.status(400).json({ error: "Le champ 'status' est requis." });
        }

        const result = await updateDossierStatus(ref, status);

        if (result.changes === 0) {
            return res.status(404).json({ error: "Dossier introuvable." });
        }

        res.json({ message: `Le statut du dossier ${ref} a été mis à jour vers '${status}'.` });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Erreur lors de la mise à jour." });
    }
});

// --- ADMIN ROUTES (Gestion Dynamique : Etapes, Roles, Permissions) ---

app.get('/v1/admin/:table', async (req, res) => {
    try {
        const rows = await getAllFromTable(req.params.table);
        res.json(rows);
    } catch (err) {
        res.status(400).json({ error: err });
    }
});

// Authentification - DOIT être avant la route générique /:table
app.post('/v1/admin/login', async (req, res) => {
    try {
        const user = await authenticateUser(req.body.username, req.body.password);

        let permissions = [];
        if (user.role_id) {
            const permIds = await getPermissionsForRole(user.role_id);
            const allPerms = await getAllFromTable('permissions');
            permissions = allPerms.filter(p => permIds.includes(p.id)).map(p => p.nom);
        } else {
            // Pas de rôle = Super Admin
            permissions = ['*'];
        }

        res.json({
            id: user.id,
            username: user.username,
            role_id: user.role_id,
            role_name: user.role_name || 'Super Admin',
            permissions: permissions
        });
    } catch (err) {
        res.status(401).json({ error: err.message });
    }
});

// Route générique (doit être après les routes spécifiques)
app.post('/v1/admin/:table', async (req, res) => {
    try {
        const newRow = await insertIntoTable(req.params.table, req.body);
        res.status(201).json(newRow);
    } catch (err) {
        res.status(400).json({ error: err.message || err });
    }
});


// Permissions liées à un Rôle
app.get('/v1/admin/roles/:id/permissions', async (req, res) => {
    try {
        const perms = await getPermissionsForRole(req.params.id);
        res.json(perms);
    } catch (err) {
        res.status(400).json({ error: err });
    }
});

app.post('/v1/admin/roles/:id/permissions', async (req, res) => {
    try {
        await assignPermissionsToRole(req.params.id, req.body.permissions);
        res.json({ success: true });
    } catch (err) {
        res.status(400).json({ error: err });
    }
});

// Étapes liées à un Service
app.get('/v1/admin/services/:id/etapes', async (req, res) => {
    try {
        const etapes = await getEtapesForService(req.params.id);
        res.json(etapes);
    } catch (err) {
        res.status(400).json({ error: err });
    }
});

app.post('/v1/admin/services/:id/etapes', async (req, res) => {
    try {
        await assignEtapesToService(req.params.id, req.body.etapes);
        res.json({ success: true });
    } catch (err) {
        res.status(400).json({ error: err });
    }
});

// Rôles (Acteurs) liés à une Étape
app.get('/v1/admin/etapes/:id/roles', async (req, res) => {
    try {
        const roles = await getRolesForEtape(req.params.id);
        res.json(roles);
    } catch (err) {
        res.status(400).json({ error: err });
    }
});

app.post('/v1/admin/etapes/:id/roles', async (req, res) => {
    try {
        await assignRolesToEtape(req.params.id, req.body.roles);
        res.json({ success: true });
    } catch (err) {
        res.status(400).json({ error: err });
    }
});

// Authentification
app.post('/v1/admin/login', async (req, res) => {
    try {
        const user = await authenticateUser(req.body.username, req.body.password);

        let permissions = [];
        if (user.role_id) {
            const permIds = await getPermissionsForRole(user.role_id);
            const allPerms = await getAllFromTable('permissions');
            permissions = allPerms.filter(p => permIds.includes(p.id)).map(p => p.nom);
        } else {
            // Super Admin
            permissions = ['*'];
        }

        res.json({
            id: user.id,
            username: user.username,
            role_id: user.role_id,
            role_name: user.role_name || 'Super Admin',
            permissions: permissions
        });
    } catch (err) {
        res.status(401).json({ error: err.message });
    }
});

// Démarrage du serveur
app.listen(PORT, () => {
    console.log(`\n======================================================`);
    console.log(`🚀 [tchad-service] Démarré sur http://localhost:${PORT}`);
    console.log(`📂 API Externe (Test de suivi) : http://localhost:${PORT}/v1/dossiers/CNC-2026-ABCD`);
    console.log(`======================================================\n`);
});
