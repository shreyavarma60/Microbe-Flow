// Native SQL Engine & Storage Layer with Permanent Persistence
class SQLiteEngine {
    constructor() {
        this.storageKey = 'microbeflow_sqlite_data_permanent';
        this.tables = this.loadTables();
        this.initSchema();
    }

    loadTables() {
        try {
            const raw = localStorage.getItem(this.storageKey);
            if (raw) {
                return JSON.parse(raw);
            }
        } catch (e) {
            console.error("Storage load error:", e);
        }
        return {};
    }

    saveTables() {
        try {
            localStorage.setItem(this.storageKey, JSON.stringify(this.tables));
        } catch (e) {
            console.error("Storage save error:", e);
        }
    }

    initSchema() {
        if (!this.tables['users'] || !Array.isArray(this.tables['users']) || this.tables['users'].length === 0) {
            this.tables['users'] = [
                { id: 1, username: 'Alex_Chen', password: '123', role: 'researcher', assigned_process: 'Bioreactor Kinetics Analysis', status: 'Active' },
                { id: 2, username: 'Maria_Santos', password: '123', role: 'student', assigned_process: 'Lead Biosorption Assay', status: 'Active' },
                { id: 3, username: 'David_Kim', password: '123', role: 'admin', assigned_process: 'Plant Command & Oversight', status: 'Active' },
                { id: 4, username: 'Priya_Nair', password: '123', role: 'researcher', assigned_process: 'Membrane Pressure Monitor', status: 'Break' }
            ];
            this.saveTables();
        }

        if (!this.tables['strains'] || !Array.isArray(this.tables['strains']) || this.tables['strains'].length === 0) {
            this.tables['strains'] = [
                { id: 1, name: 'Bacillus subtilis', min_ph: 6.5, max_ph: 7.5, opt_temp_min: 30, opt_temp_max: 37, max_press: 4.0, metals: 'Lead,Chromium', mechanism: 'Cell Wall Biosorption' },
                { id: 2, name: 'Pseudomonas putida', min_ph: 6.0, max_ph: 8.0, opt_temp_min: 25, opt_temp_max: 35, max_press: 5.5, metals: 'Chromium,Cadmium', mechanism: 'Enzymatic Reduction' },
                { id: 3, name: 'Cupriavidus metallidurans', min_ph: 5.0, max_ph: 7.5, opt_temp_min: 28, opt_temp_max: 38, max_press: 8.5, metals: 'Lead,Cadmium,Mercury,Arsenic', mechanism: 'Active Efflux Pumps' },
                { id: 4, name: 'Arthrobacter', min_ph: 7.0, max_ph: 8.5, opt_temp_min: 20, opt_temp_max: 30, max_press: 3.5, metals: 'Arsenic,Lead', mechanism: 'Bioprecipitation' },
                { id: 5, name: 'Rhodococcus', min_ph: 6.5, max_ph: 8.0, opt_temp_min: 25, opt_temp_max: 35, max_press: 4.5, metals: 'Mercury,Cadmium', mechanism: 'Extracellular Accumulation' },
                { id: 6, name: 'Geobacter sulfurreducens', min_ph: 6.0, max_ph: 7.5, opt_temp_min: 25, opt_temp_max: 35, max_press: 6.0, metals: 'Chromium,Arsenic,Lead', mechanism: 'Extracellular Electron Transfer' }
            ];
            this.saveTables();
        }
    }

    exec(query) {
        query = query.trim();

        if (query.includes('FROM strains')) {
            const values = this.tables['strains'].map(s => [
                s.name, s.min_ph, s.max_ph, s.opt_temp_min, s.opt_temp_max, s.max_press, s.metals, s.mechanism
            ]);
            return [{ values }];
        }

        if (query.includes('FROM users')) {
            const values = this.tables['users'].map(u => [
                u.username, u.role, u.assigned_process, u.status, u.id
            ]);
            return [{ values }];
        }

        return [];
    }

    prepare(query) {
        const self = this;

        // Login check (case-insensitive username check)
        if (query.includes('SELECT username, role FROM users WHERE username = :u AND password = :p')) {
            return {
                params: null,
                bind(p) { this.params = p; },
                step() {
                    const cleanUser = String(this.params[':u']).trim().toLowerCase();
                    const cleanPass = String(this.params[':p']);
                    const row = self.tables['users'].find(u => 
                        String(u.username).trim().toLowerCase() === cleanUser && 
                        String(u.password) === cleanPass
                    );
                    this.row = row;
                    return !!row;
                },
                getAsObject() { return this.row; },
                free() {}
            };
        }

        // Duplicate username check
        if (query.includes('SELECT id FROM users WHERE username = :u')) {
            return {
                params: null,
                bind(p) { this.params = p; },
                step() {
                    const cleanUser = String(this.params[':u']).trim().toLowerCase();
                    const row = self.tables['users'].find(u => 
                        String(u.username).trim().toLowerCase() === cleanUser
                    );
                    return !!row;
                },
                free() {}
            };
        }

        // INSERT into users with immediate save
        if (query.includes('INSERT INTO users')) {
            return {
                run(p) {
                    const nextId = (self.tables['users'].length ? Math.max(...self.tables['users'].map(u => u.id || 0)) : 0) + 1;
                    self.tables['users'].push({
                        id: nextId,
                        username: p[':u'],
                        password: p[':p'],
                        role: p[':role'],
                        assigned_process: p[':proc'] || 'Effluent Testing',
                        status: 'Active'
                    });
                    self.saveTables();
                },
                free() {}
            };
        }

        // UPDATE users
        if (query.includes('UPDATE users')) {
            return {
                run(p) {
                    if (p[':u']) {
                        const target = self.tables['users'].find(u => u.username === p[':u']);
                        if (target) {
                            target.assigned_process = p[':proc'];
                            target.status = p[':st'];
                        }
                    } else if (p[':id']) {
                        const target = self.tables['users'].find(u => u.id === p[':id']);
                        if (target) {
                            target.assigned_process = p[':p'];
                            target.status = p[':s'];
                        }
                    }
                    self.saveTables();
                },
                free() {}
            };
        }

        // DELETE from users
        if (query.includes('DELETE FROM users WHERE username = :u')) {
            return {
                run(p) {
                    self.tables['users'] = self.tables['users'].filter(u => u.username !== p[':u']);
                    self.saveTables();
                },
                free() {}
            };
        }

        // INSERT into strains
        if (query.includes('INSERT INTO strains')) {
            return {
                run(p) {
                    const nextId = (self.tables['strains'].length ? Math.max(...self.tables['strains'].map(s => s.id || 0)) : 0) + 1;
                    self.tables['strains'].push({
                        id: nextId,
                        name: p[':n'],
                        min_ph: p[':pmin'],
                        max_ph: p[':pmax'],
                        opt_temp_min: 25,
                        opt_temp_max: 37,
                        max_press: p[':press'],
                        metals: p[':met'],
                        mechanism: p[':mech']
                    });
                    self.saveTables();
                },
                free() {}
            };
        }

        return { bind() {}, step() { return false; }, run() {}, free() {} };
    }
}

let globalDb = null;
function getDB() {
    if (!globalDb) {
        globalDb = new SQLiteEngine();
    }
    return globalDb;
}

function saveDB() {
    if (globalDb) globalDb.saveTables();
}