/**
 * SCRIPT DE SEED - PERMISSIONS SYSTÈME
 * ======================================
 * Insère toutes les permissions système dans la base de données.
 * Chaque permission est liée à un module et à une action précise dans l'interface.
 *
 * UTILISATION :
 *   node tchad-service/seed-permissions.js
 */

const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// Même chemin que db.js
const DB_PATH = path.resolve(__dirname, 'tchad_dossiers.db');
const db = new sqlite3.Database(DB_PATH);

// ============================================================
// LISTE COMPLÈTE DES PERMISSIONS DU SYSTÈME
// ============================================================
const PERMISSIONS = [

    // --- MODULE : DOSSIERS ---
    { nom: 'CREATE_DOSSIER',         module: 'Dossiers',     description: 'Créer un nouveau dossier / plainte citoyen' },
    { nom: 'VIEW_DOSSIER',           module: 'Dossiers',     description: 'Consulter la liste des dossiers' },
    { nom: 'UPDATE_DOSSIER',         module: 'Dossiers',     description: 'Modifier le statut d\'un dossier (changer étape)' },
    { nom: 'DELETE_DOSSIER',         module: 'Dossiers',     description: 'Supprimer un dossier existant' },
    { nom: 'EXPORT_DOSSIER',         module: 'Dossiers',     description: 'Exporter les dossiers en CSV/PDF' },

    // --- MODULE : WORKFLOW (ÉTAPES) ---
    { nom: 'MANAGE_ETAPES',          module: 'Workflow',     description: 'Créer, modifier et supprimer des étapes de workflow' },
    { nom: 'VIEW_ETAPES',            module: 'Workflow',     description: 'Consulter la liste des étapes configurées' },
    { nom: 'ASSIGN_ETAPE_ROLES',     module: 'Workflow',     description: 'Assigner des acteurs (rôles) à une étape' },

    // --- MODULE : SERVICES ---
    { nom: 'MANAGE_SERVICES',        module: 'Services',     description: 'Créer et configurer des services administratifs' },
    { nom: 'VIEW_SERVICES',          module: 'Services',     description: 'Consulter la liste des services' },
    { nom: 'ASSIGN_SERVICE_ETAPES',  module: 'Services',     description: 'Associer un parcours d\'étapes à un service' },

    // --- MODULE : RÔLES ---
    { nom: 'MANAGE_ROLES',           module: 'Rôles',        description: 'Créer et gérer les rôles (profils) du système' },
    { nom: 'VIEW_ROLES',             module: 'Rôles',        description: 'Consulter la liste des rôles' },
    { nom: 'ASSIGN_ROLE_PERMS',      module: 'Rôles',        description: 'Assigner des permissions à un rôle' },

    // --- MODULE : PERMISSIONS ---
    { nom: 'MANAGE_PERMISSIONS',     module: 'Permissions',  description: 'Créer et gérer les clés de permissions système' },
    { nom: 'VIEW_PERMISSIONS',       module: 'Permissions',  description: 'Consulter la liste des permissions disponibles' },

    // --- MODULE : UTILISATEURS ---
    { nom: 'MANAGE_USERS',           module: 'Utilisateurs', description: 'Créer et gérer les comptes utilisateurs / agents' },
    { nom: 'VIEW_USERS',             module: 'Utilisateurs', description: 'Consulter la liste des utilisateurs du système' },
    { nom: 'ASSIGN_USER_ROLE',       module: 'Utilisateurs', description: 'Attribuer un rôle à un compte utilisateur' },
    { nom: 'RESET_USER_PASSWORD',    module: 'Utilisateurs', description: 'Réinitialiser le mot de passe d\'un utilisateur' },
];

// ============================================================
// EXÉCUTION
// ============================================================
console.log('\n🔐 Démarrage du seed des permissions...\n');

db.serialize(() => {
    // S'assurer que la colonne description existe
    db.run(`ALTER TABLE permissions ADD COLUMN description TEXT`, () => {});

    let inserted = 0;
    let skipped = 0;
    let done = 0;

    const total = PERMISSIONS.length;

    PERMISSIONS.forEach((perm) => {
        db.run(
            `INSERT OR IGNORE INTO permissions (nom, module, description) VALUES (?, ?, ?)`,
            [perm.nom, perm.module, perm.description],
            function (err) {
                if (err) {
                    console.error(`  ❌ Erreur sur ${perm.nom}: ${err.message}`);
                } else if (this.changes > 0) {
                    console.log(`  ✅ [${perm.module.padEnd(15)}] ${perm.nom}`);
                    inserted++;
                } else {
                    console.log(`  ⚠️  [${perm.module.padEnd(15)}] ${perm.nom} (déjà existante)`);
                    skipped++;
                }

                done++;
                if (done === total) {
                    console.log(`\n📊 Résultat :`);
                    console.log(`   ✅ ${inserted} permission(s) ajoutée(s)`);
                    console.log(`   ⚠️  ${skipped} permission(s) déjà existante(s)`);
                    console.log(`   📌 ${total} permissions au total dans le système\n`);
                    console.log('🎉 Seed terminé avec succès !\n');
                    db.close();
                }
            }
        );
    });
});
