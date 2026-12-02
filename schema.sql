CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL,
    assigned_process TEXT DEFAULT 'Effluent Testing',
    status TEXT DEFAULT 'Active'
);

CREATE TABLE IF NOT EXISTS strains (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    min_ph REAL NOT NULL,
    max_ph REAL NOT NULL,
    opt_temp_min REAL NOT NULL,
    opt_temp_max REAL NOT NULL,
    max_press REAL NOT NULL,
    metals TEXT NOT NULL,
    mechanism TEXT NOT NULL
);

INSERT OR IGNORE INTO strains (name, min_ph, max_ph, opt_temp_min, opt_temp_max, max_press, metals, mechanism) VALUES 
('Bacillus subtilis', 6.5, 7.5, 30, 37, 4.0, 'Lead,Chromium', 'Cell Wall Biosorption'),
('Pseudomonas putida', 6.0, 8.0, 25, 35, 5.5, 'Chromium,Cadmium', 'Enzymatic Reduction'),
('Cupriavidus metallidurans', 5.0, 7.5, 28, 38, 8.5, 'Lead,Cadmium,Mercury,Arsenic', 'Active Efflux Pumps'),
('Arthrobacter', 7.0, 8.5, 20, 30, 3.5, 'Arsenic,Lead', 'Bioprecipitation'),
('Rhodococcus', 6.5, 8.0, 25, 35, 4.5, 'Mercury,Cadmium', 'Extracellular Accumulation'),
('Geobacter sulfurreducens', 6.0, 7.5, 25, 35, 6.0, 'Chromium,Arsenic,Lead', 'Extracellular Electron Transfer');