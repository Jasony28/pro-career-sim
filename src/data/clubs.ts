import type { ClubDef, TacticalStyle } from '../store/types';
import { LEAGUES } from './leagues';

/**
 * Base de données des clubs (noms inspirés du réel, librement éditables).
 * Format compact d'une ligne :
 * [id, nom, abréviation, prestige (1–100), installations (1–5), style, couleur principale, couleur secondaire]
 * Style : P = Possession, C = Contre-attaque, H = Pressing haut, B = Bloc bas.
 */
type StyleCode = 'P' | 'C' | 'H' | 'B';
type ClubRow = [string, string, string, number, number, StyleCode, string, string];

const STYLE_MAP: Record<StyleCode, TacticalStyle> = {
  P: 'possession',
  C: 'counter',
  H: 'pressing',
  B: 'lowblock',
};

const RAW_CLUBS: Record<string, ClubRow[]> = {
  fr1: [
    ['psg', 'Paris Saint-Germain', 'PSG', 92, 5, 'P', '#004170', '#da291c'],
    ['marseille', 'Olympique de Marseille', 'OM', 78, 4, 'H', '#2faee0', '#ffffff'],
    ['monaco', 'AS Monaco', 'ASM', 76, 5, 'H', '#e51b22', '#ffffff'],
    ['lyon', 'Olympique Lyonnais', 'OL', 74, 5, 'P', '#ffffff', '#1d3a8f'],
    ['lille', 'LOSC Lille', 'LOSC', 73, 4, 'C', '#e01e13', '#1c2a54'],
    ['nice', 'OGC Nice', 'OGCN', 68, 4, 'P', '#c8102e', '#000000'],
    ['lens', 'RC Lens', 'RCL', 67, 4, 'H', '#fde200', '#e3001b'],
    ['rennes', 'Stade Rennais', 'SRFC', 66, 5, 'P', '#e2001a', '#000000'],
    ['strasbourg', 'RC Strasbourg', 'RCSA', 62, 4, 'H', '#009fe3', '#ffffff'],
    ['brest', 'Stade Brestois', 'SB29', 58, 3, 'C', '#e30613', '#ffffff'],
    ['toulouse', 'Toulouse FC', 'TFC', 56, 3, 'C', '#5b2c86', '#ffffff'],
    ['nantes', 'FC Nantes', 'FCN', 57, 3, 'B', '#fce300', '#00854a'],
    ['auxerre', 'AJ Auxerre', 'AJA', 50, 3, 'B', '#ffffff', '#0063a6'],
    ['angers', 'Angers SCO', 'SCO', 48, 3, 'B', '#000000', '#ffffff'],
    ['le-havre', 'Le Havre AC', 'HAC', 48, 3, 'B', '#9cc3e5', '#1b365d'],
    ['lorient', 'FC Lorient', 'FCL', 49, 3, 'C', '#f58220', '#000000'],
    ['paris-fc', 'Paris FC', 'PFC', 52, 3, 'C', '#1a2a4f', '#c5a35a'],
    ['metz', 'FC Metz', 'FCM', 47, 3, 'B', '#7b1830', '#ffffff'],
  ],
  fr2: [
    ['saint-etienne', 'AS Saint-Étienne', 'ASSE', 52, 4, 'H', '#009639', '#ffffff'],
    ['montpellier', 'Montpellier HSC', 'MHSC', 47, 4, 'C', '#ff7f00', '#002e6e'],
    ['reims', 'Stade de Reims', 'SDR', 47, 4, 'P', '#e2001a', '#ffffff'],
    ['guingamp', 'EA Guingamp', 'EAG', 38, 3, 'C', '#e2001a', '#000000'],
    ['red-star', 'Red Star FC', 'RSFC', 37, 2, 'H', '#00843d', '#ffffff'],
    ['pau', 'Pau FC', 'PFC', 33, 2, 'C', '#ffd100', '#003da5'],
    ['laval', 'Stade Lavallois', 'SL', 33, 2, 'B', '#f58220', '#000000'],
    ['annecy', 'FC Annecy', 'FCA', 32, 2, 'B', '#e30613', '#ffffff'],
    ['grenoble', 'Grenoble Foot 38', 'GF38', 33, 3, 'C', '#0055a4', '#ffffff'],
    ['bastia', 'SC Bastia', 'SCB', 36, 2, 'B', '#0047ab', '#ffffff'],
    ['amiens', 'Amiens SC', 'ASC', 36, 3, 'C', '#ffffff', '#000000'],
    ['clermont', 'Clermont Foot', 'CF63', 37, 3, 'P', '#b3122e', '#2c3e7b'],
    ['rodez', 'Rodez AF', 'RAF', 30, 2, 'P', '#e2001a', '#ffd100'],
    ['dunkerque', 'USL Dunkerque', 'USLD', 31, 2, 'P', '#0055a4', '#ffffff'],
    ['troyes', 'ES Troyes AC', 'ESTAC', 38, 3, 'C', '#004b9b', '#ffffff'],
    ['le-mans', 'Le Mans FC', 'LMFC', 30, 3, 'H', '#e30613', '#f9d71c'],
    ['boulogne', 'US Boulogne', 'USBCO', 27, 2, 'B', '#e30613', '#000000'],
    ['nancy', 'AS Nancy Lorraine', 'ASNL', 32, 3, 'C', '#e2001a', '#ffffff'],
  ],
  fr3: [
    ['sochaux', 'FC Sochaux', 'FCSM', 27, 3, 'C', '#ffd100', '#003da5'],
    ['valenciennes', 'Valenciennes FC', 'VAFC', 24, 2, 'B', '#e30613', '#ffffff'],
    ['caen', 'Stade Malherbe Caen', 'SMC', 28, 3, 'C', '#0055a4', '#e30613'],
    ['ajaccio', 'AC Ajaccio', 'ACA', 24, 2, 'B', '#e30613', '#ffffff'],
    ['orleans', 'US Orléans', 'USO', 20, 2, 'C', '#e30613', '#ffd100'],
    ['versailles', 'FC Versailles', 'FCV', 18, 2, 'P', '#002e6e', '#ffffff'],
    ['rouen', 'FC Rouen', 'FCR', 19, 2, 'H', '#e30613', '#ffffff'],
    ['quevilly', 'US Quevilly-Rouen', 'QRM', 18, 2, 'C', '#ffd100', '#e30613'],
    ['dijon', 'Dijon FCO', 'DFCO', 25, 3, 'P', '#e30613', '#ffffff'],
    ['concarneau', 'US Concarneau', 'USC', 15, 1, 'B', '#e30613', '#002e6e'],
    ['bourg', 'FC Bourg-Péronnas', 'FBBP', 15, 2, 'C', '#e30613', '#ffffff'],
    ['aubagne', 'Aubagne FC', 'AFC', 12, 1, 'H', '#004b9b', '#ffd100'],
    ['chateauroux', 'LB Châteauroux', 'LBC', 17, 2, 'B', '#002e6e', '#e30613'],
    ['villefranche', 'FC Villefranche', 'FCVB', 13, 1, 'C', '#004b9b', '#ffffff'],
    ['fleury', 'FC Fleury 91', 'FCF', 11, 1, 'H', '#004b9b', '#e30613'],
    ['le-puy', 'Le Puy Foot 43', 'LPF', 12, 1, 'B', '#00843d', '#ffffff'],
  ],
  en1: [
    ['man-city', 'Manchester City', 'MCI', 95, 5, 'P', '#6cabdd', '#1c2c5b'],
    ['liverpool', 'Liverpool FC', 'LIV', 95, 5, 'H', '#c8102e', '#f6eb61'],
    ['arsenal', 'Arsenal FC', 'ARS', 93, 5, 'P', '#ef0107', '#ffffff'],
    ['chelsea', 'Chelsea FC', 'CHE', 90, 5, 'P', '#034694', '#ffffff'],
    ['man-united', 'Manchester United', 'MUN', 89, 5, 'C', '#da291c', '#fbe122'],
    ['tottenham', 'Tottenham Hotspur', 'TOT', 85, 5, 'H', '#ffffff', '#132257'],
    ['newcastle', 'Newcastle United', 'NEW', 84, 4, 'H', '#241f20', '#ffffff'],
    ['aston-villa', 'Aston Villa', 'AVL', 80, 4, 'C', '#670e36', '#95bfe5'],
    ['brighton', 'Brighton & Hove Albion', 'BHA', 74, 4, 'P', '#0057b8', '#ffffff'],
    ['west-ham', 'West Ham United', 'WHU', 72, 4, 'C', '#7a263a', '#1bb1e7'],
    ['nottingham', 'Nottingham Forest', 'NFO', 70, 3, 'C', '#dd0000', '#ffffff'],
    ['crystal-palace', 'Crystal Palace', 'CRY', 70, 3, 'C', '#1b458f', '#c4122e'],
    ['brentford', 'Brentford FC', 'BRE', 68, 4, 'H', '#e30613', '#ffffff'],
    ['fulham', 'Fulham FC', 'FUL', 68, 4, 'P', '#ffffff', '#000000'],
    ['bournemouth', 'AFC Bournemouth', 'BOU', 68, 3, 'H', '#da291c', '#000000'],
    ['everton', 'Everton FC', 'EVE', 70, 4, 'B', '#003399', '#ffffff'],
    ['wolves', 'Wolverhampton Wanderers', 'WOL', 67, 4, 'C', '#fdb913', '#231f20'],
    ['leeds', 'Leeds United', 'LEE', 66, 3, 'H', '#ffffff', '#1d428a'],
    ['sunderland', 'Sunderland AFC', 'SUN', 62, 3, 'B', '#eb172b', '#ffffff'],
    ['burnley', 'Burnley FC', 'BUR', 60, 3, 'B', '#6c1d45', '#99d6ea'],
  ],
  en2: [
    ['leicester', 'Leicester City', 'LEI', 62, 4, 'P', '#003090', '#fdbe11'],
    ['southampton', 'Southampton FC', 'SOU', 60, 4, 'P', '#d71920', '#ffffff'],
    ['ipswich', 'Ipswich Town', 'IPS', 56, 3, 'H', '#0044a9', '#ffffff'],
    ['sheffield-utd', 'Sheffield United', 'SHU', 55, 3, 'B', '#ee2737', '#ffffff'],
    ['middlesbrough', 'Middlesbrough FC', 'MID', 53, 3, 'C', '#e11b22', '#ffffff'],
    ['coventry', 'Coventry City', 'COV', 52, 3, 'H', '#59cbe8', '#ffffff'],
    ['norwich', 'Norwich City', 'NOR', 52, 3, 'P', '#fff200', '#00a650'],
    ['west-brom', 'West Bromwich Albion', 'WBA', 52, 3, 'B', '#122f67', '#ffffff'],
    ['watford', 'Watford FC', 'WAT', 50, 3, 'C', '#fbee23', '#ed2127'],
    ['hull', 'Hull City', 'HUL', 47, 3, 'C', '#f5a12d', '#000000'],
    ['bristol-city', 'Bristol City', 'BRC', 47, 3, 'P', '#e21836', '#ffffff'],
    ['stoke', 'Stoke City', 'STK', 48, 3, 'B', '#e03a3e', '#ffffff'],
    ['swansea', 'Swansea City', 'SWA', 47, 3, 'P', '#ffffff', '#000000'],
    ['millwall', 'Millwall FC', 'MIL', 45, 2, 'B', '#001d5e', '#ffffff'],
    ['qpr', 'Queens Park Rangers', 'QPR', 44, 2, 'C', '#1d5ba4', '#ffffff'],
    ['blackburn', 'Blackburn Rovers', 'BLB', 46, 3, 'C', '#009ee0', '#ffffff'],
    ['preston', 'Preston North End', 'PNE', 43, 2, 'B', '#ffffff', '#002f6c'],
    ['derby', 'Derby County', 'DER', 47, 3, 'B', '#ffffff', '#000000'],
    ['sheffield-wed', 'Sheffield Wednesday', 'SHW', 44, 3, 'B', '#4b70c4', '#ffffff'],
    ['portsmouth', 'Portsmouth FC', 'POR', 43, 2, 'H', '#001489', '#ffffff'],
  ],
  es1: [
    ['real-madrid', 'Real Madrid', 'RMA', 99, 5, 'C', '#ffffff', '#febe10'],
    ['barcelona', 'FC Barcelona', 'BAR', 96, 5, 'P', '#a50044', '#004d98'],
    ['atletico', 'Atlético de Madrid', 'ATM', 88, 5, 'B', '#cb3524', '#272e61'],
    ['athletic', 'Athletic Club', 'ATH', 78, 4, 'H', '#ee2523', '#ffffff'],
    ['real-sociedad', 'Real Sociedad', 'RSO', 76, 4, 'P', '#0067b1', '#ffffff'],
    ['villarreal', 'Villarreal CF', 'VIL', 77, 4, 'P', '#ffe667', '#005187'],
    ['betis', 'Real Betis', 'BET', 75, 4, 'P', '#00954c', '#ffffff'],
    ['sevilla', 'Sevilla FC', 'SEV', 74, 4, 'C', '#ffffff', '#d8001b'],
    ['valencia', 'Valencia CF', 'VAL', 70, 4, 'C', '#ffffff', '#ee3524'],
    ['girona', 'Girona FC', 'GIR', 68, 3, 'P', '#cd2534', '#ffffff'],
    ['celta', 'Celta de Vigo', 'CEL', 65, 3, 'P', '#8ac3ee', '#ffffff'],
    ['osasuna', 'CA Osasuna', 'OSA', 62, 3, 'B', '#d91a21', '#0a346f'],
    ['rayo', 'Rayo Vallecano', 'RAY', 60, 2, 'H', '#ffffff', '#e53027'],
    ['mallorca', 'RCD Mallorca', 'MLL', 61, 3, 'B', '#e20613', '#000000'],
    ['getafe', 'Getafe CF', 'GET', 60, 3, 'B', '#005999', '#ffffff'],
    ['espanyol', 'RCD Espanyol', 'ESP', 62, 4, 'C', '#007fc8', '#ffffff'],
    ['alaves', 'Deportivo Alavés', 'ALA', 58, 3, 'B', '#0761af', '#ffffff'],
    ['levante', 'Levante UD', 'LEV', 55, 3, 'C', '#b4053f', '#004b9b'],
    ['elche', 'Elche CF', 'ELC', 54, 3, 'C', '#ffffff', '#05642c'],
    ['oviedo', 'Real Oviedo', 'OVI', 54, 3, 'B', '#0047ab', '#ffffff'],
  ],
  es2: [
    ['valladolid', 'Real Valladolid', 'VLL', 50, 3, 'B', '#921b88', '#ffffff'],
    ['las-palmas', 'UD Las Palmas', 'LPA', 50, 3, 'P', '#ffe400', '#0b5fac'],
    ['leganes', 'CD Leganés', 'LEG', 48, 3, 'B', '#ffffff', '#0057a8'],
    ['almeria', 'UD Almería', 'ALM', 48, 3, 'C', '#ee1119', '#ffffff'],
    ['granada', 'Granada CF', 'GRA', 47, 3, 'C', '#c31632', '#ffffff'],
    ['sporting', 'Sporting de Gijón', 'SPG', 46, 3, 'H', '#e30613', '#ffffff'],
    ['racing', 'Racing de Santander', 'RAC', 44, 3, 'C', '#00843d', '#ffffff'],
    ['zaragoza', 'Real Zaragoza', 'ZAR', 46, 3, 'B', '#ffffff', '#00309a'],
    ['cadiz', 'Cádiz CF', 'CAD', 46, 3, 'B', '#ffe600', '#004b9b'],
    ['deportivo', 'Deportivo La Coruña', 'DEP', 48, 3, 'P', '#ffffff', '#0066b3'],
    ['malaga', 'Málaga CF', 'MAL', 47, 3, 'C', '#64b5f6', '#ffffff'],
    ['eibar', 'SD Eibar', 'EIB', 42, 3, 'H', '#004b9b', '#b4053f'],
    ['huesca', 'SD Huesca', 'HUE', 38, 2, 'B', '#004b9b', '#b4053f'],
    ['mirandes', 'CD Mirandés', 'MIR', 36, 2, 'H', '#e30613', '#000000'],
    ['burgos', 'Burgos CF', 'BUR', 36, 2, 'B', '#ffffff', '#000000'],
    ['albacete', 'Albacete Balompié', 'ALB', 37, 2, 'C', '#ffffff', '#e30613'],
    ['castellon', 'CD Castellón', 'CAS', 37, 2, 'P', '#000000', '#ffffff'],
    ['cordoba', 'Córdoba CF', 'COR', 38, 2, 'C', '#ffffff', '#00843d'],
    ['andorra', 'FC Andorra', 'AND', 35, 2, 'P', '#002e6e', '#ffd100'],
    ['cultural', 'Cultural Leonesa', 'CYD', 33, 2, 'B', '#ffffff', '#000000'],
  ],
  it1: [
    ['inter', 'Inter', 'INT', 91, 5, 'C', '#0068a8', '#000000'],
    ['milan', 'AC Milan', 'MIL', 88, 5, 'H', '#fb090b', '#000000'],
    ['juventus', 'Juventus', 'JUV', 89, 5, 'B', '#ffffff', '#000000'],
    ['napoli', 'SSC Napoli', 'NAP', 86, 4, 'P', '#12a0d7', '#ffffff'],
    ['atalanta', 'Atalanta', 'ATA', 82, 4, 'H', '#1e71b8', '#000000'],
    ['roma', 'AS Roma', 'ROM', 82, 4, 'C', '#8e1f2f', '#f0bc42'],
    ['lazio', 'SS Lazio', 'LAZ', 76, 4, 'P', '#87d8f7', '#ffffff'],
    ['fiorentina', 'ACF Fiorentina', 'FIO', 72, 4, 'P', '#482e92', '#ffffff'],
    ['bologna', 'Bologna FC', 'BOL', 72, 4, 'H', '#1a2f48', '#a21c26'],
    ['como', 'Como 1907', 'COM', 68, 4, 'P', '#1b3f8b', '#ffffff'],
    ['torino', 'Torino FC', 'TOR', 64, 3, 'B', '#8a1e03', '#ffffff'],
    ['udinese', 'Udinese', 'UDI', 60, 4, 'B', '#ffffff', '#000000'],
    ['genoa', 'Genoa CFC', 'GEN', 58, 3, 'H', '#a6192e', '#002e6e'],
    ['cagliari', 'Cagliari Calcio', 'CAG', 54, 3, 'B', '#a6192e', '#002e6e'],
    ['lecce', 'US Lecce', 'LEC', 50, 2, 'B', '#ffd100', '#e30613'],
    ['parma', 'Parma Calcio', 'PAR', 56, 3, 'C', '#ffffff', '#ffd100'],
    ['verona', 'Hellas Verona', 'VER', 52, 3, 'C', '#002e6e', '#ffd100'],
    ['sassuolo', 'US Sassuolo', 'SAS', 55, 4, 'P', '#00a650', '#000000'],
    ['pisa', 'Pisa SC', 'PIS', 48, 2, 'B', '#002e6e', '#000000'],
    ['cremonese', 'US Cremonese', 'CRE', 48, 3, 'B', '#c8102e', '#9ea2a2'],
  ],
  it2: [
    ['empoli', 'Empoli FC', 'EMP', 46, 4, 'P', '#0055a4', '#ffffff'],
    ['monza', 'AC Monza', 'MON', 47, 4, 'C', '#e30613', '#ffffff'],
    ['venezia', 'Venezia FC', 'VEN', 45, 3, 'P', '#000000', '#f58220'],
    ['palermo', 'Palermo FC', 'PAL', 46, 3, 'C', '#f4a6c6', '#000000'],
    ['sampdoria', 'UC Sampdoria', 'SAM', 46, 3, 'P', '#1f4e9e', '#ffffff'],
    ['bari', 'SSC Bari', 'BAR', 40, 3, 'B', '#ffffff', '#e30613'],
    ['spezia', 'Spezia Calcio', 'SPE', 41, 3, 'C', '#ffffff', '#000000'],
    ['cesena', 'Cesena FC', 'CES', 36, 2, 'H', '#ffffff', '#000000'],
    ['modena', 'Modena FC', 'MOD', 37, 2, 'B', '#ffd100', '#002e6e'],
    ['catanzaro', 'US Catanzaro', 'CAT', 35, 2, 'P', '#ffd100', '#e30613'],
    ['frosinone', 'Frosinone Calcio', 'FRO', 38, 3, 'H', '#ffd100', '#0055a4'],
    ['reggiana', 'AC Reggiana', 'REG', 33, 2, 'B', '#8a1538', '#ffffff'],
    ['sudtirol', 'FC Südtirol', 'SUD', 31, 3, 'B', '#ffffff', '#e30613'],
    ['carrarese', 'Carrarese Calcio', 'CAR', 28, 2, 'C', '#ffd100', '#0055a4'],
    ['juve-stabia', 'Juve Stabia', 'JST', 29, 2, 'B', '#ffd100', '#0055a4'],
    ['padova', 'Calcio Padova', 'PAD', 32, 2, 'C', '#ffffff', '#e30613'],
    ['avellino', 'US Avellino', 'AVE', 31, 2, 'H', '#00843d', '#ffffff'],
    ['mantova', 'Mantova 1911', 'MAN', 30, 2, 'P', '#ffffff', '#e30613'],
    ['pescara', 'Delfino Pescara', 'PES', 31, 2, 'P', '#48b9e9', '#ffffff'],
    ['entella', 'Virtus Entella', 'ENT', 26, 2, 'B', '#48b9e9', '#ffffff'],
  ],
  de1: [
    ['bayern', 'Bayern Munich', 'FCB', 96, 5, 'P', '#dc052d', '#ffffff'],
    ['dortmund', 'Borussia Dortmund', 'BVB', 86, 5, 'H', '#fde100', '#000000'],
    ['leverkusen', 'Bayer Leverkusen', 'B04', 85, 5, 'P', '#e32221', '#000000'],
    ['leipzig', 'RB Leipzig', 'RBL', 82, 5, 'H', '#ffffff', '#dd0741'],
    ['frankfurt', 'Eintracht Francfort', 'SGE', 77, 4, 'C', '#e1000f', '#000000'],
    ['stuttgart', 'VfB Stuttgart', 'VFB', 76, 4, 'H', '#ffffff', '#e32219'],
    ['freiburg', 'SC Fribourg', 'SCF', 70, 4, 'B', '#e2001a', '#000000'],
    ['wolfsburg', 'VfL Wolfsburg', 'WOB', 68, 5, 'C', '#65b32e', '#ffffff'],
    ['gladbach', "Borussia M'gladbach", 'BMG', 68, 4, 'C', '#ffffff', '#000000'],
    ['mainz', 'Mayence 05', 'M05', 63, 3, 'H', '#c3141e', '#ffffff'],
    ['union-berlin', 'Union Berlin', 'FCU', 63, 3, 'B', '#eb1923', '#ffffff'],
    ['hoffenheim', 'TSG Hoffenheim', 'TSG', 64, 5, 'H', '#1961b5', '#ffffff'],
    ['werder', 'Werder Brême', 'SVW', 64, 4, 'C', '#1d9053', '#ffffff'],
    ['augsburg', 'FC Augsbourg', 'FCA', 58, 3, 'B', '#ba3733', '#46714d'],
    ['heidenheim', 'FC Heidenheim', 'FCH', 52, 3, 'B', '#e30613', '#003d7c'],
    ['st-pauli', 'FC St. Pauli', 'STP', 56, 3, 'B', '#624839', '#ffffff'],
    ['koln', 'FC Cologne', 'KOE', 60, 4, 'C', '#ffffff', '#ed1c24'],
    ['hamburg', 'Hambourg SV', 'HSV', 62, 4, 'P', '#ffffff', '#0a3f86'],
  ],
  de2: [
    ['schalke', 'Schalke 04', 'S04', 55, 4, 'C', '#004d9d', '#ffffff'],
    ['hertha', 'Hertha Berlin', 'BSC', 50, 4, 'C', '#005ca9', '#ffffff'],
    ['hannover', 'Hanovre 96', 'H96', 46, 3, 'C', '#00a650', '#000000'],
    ['dusseldorf', 'Fortuna Düsseldorf', 'F95', 46, 3, 'H', '#ed1c24', '#ffffff'],
    ['kaiserslautern', 'FC Kaiserslautern', 'FCK', 46, 3, 'H', '#e30613', '#ffffff'],
    ['nurnberg', 'FC Nuremberg', 'FCN', 45, 3, 'P', '#ad1732', '#000000'],
    ['karlsruhe', 'Karlsruher SC', 'KSC', 42, 3, 'C', '#004b9b', '#ffffff'],
    ['paderborn', 'SC Paderborn', 'SCP', 40, 3, 'H', '#004b9b', '#000000'],
    ['darmstadt', 'SV Darmstadt 98', 'D98', 42, 3, 'B', '#004b9b', '#ffffff'],
    ['bochum', 'VfL Bochum', 'BOC', 46, 3, 'B', '#005ca9', '#ffffff'],
    ['kiel', 'Holstein Kiel', 'KIE', 43, 3, 'P', '#004b9b', '#e30613'],
    ['magdeburg', 'FC Magdebourg', 'FCM', 41, 3, 'P', '#004b9b', '#ffffff'],
    ['braunschweig', 'Eintracht Brunswick', 'EBS', 40, 3, 'B', '#ffd100', '#004b9b'],
    ['elversberg', 'SV Elversberg', 'SVE', 36, 2, 'P', '#000000', '#ffffff'],
    ['furth', 'Greuther Fürth', 'SGF', 39, 3, 'C', '#00a650', '#ffffff'],
    ['munster', 'Preußen Münster', 'SCP', 33, 2, 'B', '#00a650', '#000000'],
    ['bielefeld', 'Arminia Bielefeld', 'DSC', 40, 3, 'H', '#004b9b', '#000000'],
    ['dresden', 'Dynamo Dresde', 'SGD', 40, 3, 'H', '#ffd100', '#000000'],
  ],
  be1: [
    ['club-brugge', 'Club Bruges', 'CLB', 66, 4, 'P', '#0072ce', '#000000'],
    ['anderlecht', 'RSC Anderlecht', 'AND', 62, 4, 'P', '#4f2d7f', '#ffffff'],
    ['union-sg', 'Union Saint-Gilloise', 'USG', 60, 3, 'H', '#ffd100', '#004b9b'],
    ['genk', 'KRC Genk', 'GNK', 58, 4, 'H', '#004b9b', '#ffffff'],
    ['gent', 'KAA La Gantoise', 'GNT', 56, 4, 'C', '#004b9b', '#ffffff'],
    ['antwerp', 'Royal Antwerp', 'RAFC', 56, 3, 'C', '#e30613', '#ffffff'],
    ['standard', 'Standard de Liège', 'STL', 54, 3, 'C', '#e30613', '#ffffff'],
    ['charleroi', 'Sporting Charleroi', 'CHA', 48, 3, 'B', '#000000', '#ffffff'],
    ['mechelen', 'KV Malines', 'KVM', 47, 3, 'C', '#ffd100', '#e30613'],
    ['westerlo', 'KVC Westerlo', 'WES', 44, 3, 'P', '#ffd100', '#004b9b'],
    ['ohl', 'OH Louvain', 'OHL', 44, 3, 'B', '#e30613', '#ffffff'],
    ['cercle', 'Cercle Bruges', 'CER', 44, 3, 'H', '#00843d', '#000000'],
    ['stvv', 'Saint-Trond', 'STV', 42, 3, 'B', '#ffd100', '#004b9b'],
    ['dender', 'FCV Dender', 'DEN', 36, 2, 'B', '#004b9b', '#ffffff'],
    ['la-louviere', 'RAAL La Louvière', 'RAAL', 34, 2, 'C', '#00843d', '#e30613'],
    ['zulte', 'Zulte Waregem', 'ZWA', 38, 3, 'C', '#e30613', '#ffffff'],
  ],
  nl1: [
    ['psv', 'PSV Eindhoven', 'PSV', 74, 5, 'H', '#ed1c24', '#ffffff'],
    ['ajax', 'Ajax Amsterdam', 'AJA', 74, 5, 'P', '#d2122e', '#ffffff'],
    ['feyenoord', 'Feyenoord', 'FEY', 72, 4, 'H', '#ed1c24', '#ffffff'],
    ['az', 'AZ Alkmaar', 'AZ', 64, 4, 'P', '#e30613', '#ffffff'],
    ['twente', 'FC Twente', 'TWE', 60, 4, 'C', '#e30613', '#ffffff'],
    ['utrecht', 'FC Utrecht', 'UTR', 58, 4, 'H', '#e30613', '#ffffff'],
    ['go-ahead', 'Go Ahead Eagles', 'GAE', 50, 3, 'C', '#e30613', '#ffd100'],
    ['nec', 'NEC Nimègue', 'NEC', 50, 3, 'P', '#e30613', '#00843d'],
    ['heerenveen', 'SC Heerenveen', 'HEE', 50, 4, 'C', '#004b9b', '#ffffff'],
    ['sparta', 'Sparta Rotterdam', 'SPA', 46, 3, 'B', '#e30613', '#ffffff'],
    ['groningen', 'FC Groningen', 'GRO', 47, 3, 'C', '#00843d', '#ffffff'],
    ['sittard', 'Fortuna Sittard', 'FOR', 43, 3, 'B', '#ffd100', '#00843d'],
    ['zwolle', 'PEC Zwolle', 'PEC', 43, 3, 'C', '#004b9b', '#ffffff'],
    ['heracles', 'Heracles Almelo', 'HER', 42, 3, 'B', '#000000', '#ffffff'],
    ['nac', 'NAC Breda', 'NAC', 42, 3, 'C', '#ffd100', '#000000'],
    ['excelsior', 'Excelsior Rotterdam', 'EXC', 38, 2, 'B', '#e30613', '#000000'],
    ['volendam', 'FC Volendam', 'VOL', 37, 2, 'B', '#f58220', '#ffffff'],
    ['telstar', 'Telstar', 'TEL', 33, 2, 'C', '#ffffff', '#004b9b'],
  ],
  sa1: [
    ['al-hilal', 'Al-Hilal', 'HIL', 74, 5, 'P', '#0055a4', '#ffffff'],
    ['al-nassr', 'Al-Nassr', 'NAS', 73, 5, 'C', '#ffd100', '#004b9b'],
    ['al-ittihad', 'Al-Ittihad', 'ITT', 71, 5, 'C', '#ffd100', '#000000'],
    ['al-ahli', 'Al-Ahli', 'AHL', 70, 5, 'P', '#00843d', '#ffffff'],
    ['al-qadsiah', 'Al-Qadsiah', 'QAD', 62, 4, 'H', '#e30613', '#ffd100'],
    ['al-shabab', 'Al-Shabab', 'SHA', 56, 4, 'C', '#ffffff', '#000000'],
    ['al-ettifaq', 'Al-Ettifaq', 'ETT', 56, 4, 'P', '#00843d', '#e30613'],
    ['al-taawoun', 'Al-Taawoun', 'TAA', 50, 3, 'C', '#ffd100', '#004b9b'],
    ['al-fateh', 'Al-Fateh', 'FAT', 46, 3, 'B', '#00843d', '#ffffff'],
    ['al-khaleej', 'Al-Khaleej', 'KHA', 44, 3, 'B', '#ffd100', '#00843d'],
    ['al-fayha', 'Al-Fayha', 'FAY', 44, 3, 'B', '#f58220', '#004b9b'],
    ['al-riyadh', 'Al-Riyadh', 'RIY', 42, 3, 'C', '#e30613', '#000000'],
    ['damac', 'Damac FC', 'DAM', 42, 3, 'B', '#8a1538', '#ffd100'],
    ['al-okhdood', 'Al-Okhdood', 'OKH', 38, 2, 'B', '#004b9b', '#ffffff'],
    ['al-kholood', 'Al-Kholood', 'KHO', 38, 2, 'C', '#e30613', '#ffffff'],
    ['al-hazem', 'Al-Hazem', 'HAZ', 36, 2, 'B', '#ffffff', '#004b9b'],
  ],
  us1: [
    ['inter-miami', 'Inter Miami', 'MIA', 66, 5, 'P', '#f7b5cd', '#231f20'],
    ['la-galaxy', 'LA Galaxy', 'LAG', 60, 5, 'P', '#00245d', '#ffd200'],
    ['lafc', 'Los Angeles FC', 'LAFC', 60, 5, 'H', '#000000', '#c39e6d'],
    ['seattle', 'Seattle Sounders', 'SEA', 55, 4, 'C', '#5d9741', '#005595'],
    ['atlanta', 'Atlanta United', 'ATL', 54, 5, 'H', '#80000a', '#a29061'],
    ['nycfc', 'New York City FC', 'NYC', 53, 4, 'P', '#6cace4', '#041e42'],
    ['ny-red-bulls', 'New York Red Bulls', 'RBNY', 52, 4, 'H', '#ed1e36', '#ffffff'],
    ['columbus', 'Columbus Crew', 'CLB', 54, 4, 'P', '#fedd00', '#000000'],
    ['cincinnati', 'FC Cincinnati', 'CIN', 54, 4, 'C', '#003087', '#fe5000'],
    ['philadelphia', 'Philadelphia Union', 'PHI', 52, 4, 'H', '#071b2c', '#b19b69'],
    ['orlando', 'Orlando City', 'ORL', 50, 4, 'C', '#633492', '#fdd116'],
    ['nashville', 'Nashville SC', 'NSH', 48, 4, 'B', '#ece83a', '#1f1646'],
    ['austin', 'Austin FC', 'ATX', 46, 4, 'P', '#00b140', '#000000'],
    ['portland', 'Portland Timbers', 'POR', 48, 4, 'C', '#004812', '#d69a00'],
    ['toronto', 'Toronto FC', 'TOR', 46, 4, 'C', '#b81137', '#ffffff'],
    ['montreal', 'CF Montréal', 'MTL', 44, 4, 'B', '#000000', '#0033a1'],
  ],
};

/** GEN moyen d'un effectif en fonction du prestige. */
export function prestigeToAvgGen(prestige: number): number {
  return Math.round(44 + prestige * 0.42);
}

/** Budget annuel en euros en fonction du prestige et de la richesse de la ligue. */
export function prestigeToBudget(prestige: number, wealth: number): number {
  const millions = Math.pow(prestige / 100, 2.2) * 550 * wealth + 1.5;
  return Math.round(millions * 10) * 100_000;
}

function buildClubs(): ClubDef[] {
  const clubs: ClubDef[] = [];
  for (const league of LEAGUES) {
    const rows = RAW_CLUBS[league.id];
    if (!rows) throw new Error(`Aucun club pour la ligue ${league.id}`);
    if (rows.length !== league.teamCount) {
      throw new Error(`La ligue ${league.id} doit contenir ${league.teamCount} clubs (trouvé : ${rows.length})`);
    }
    for (const [id, name, shortName, prestige, facilities, style, primary, secondary] of rows) {
      clubs.push({
        id,
        name,
        shortName,
        leagueId: league.id,
        country: league.country,
        prestige,
        facilities,
        style: STYLE_MAP[style],
        colors: { primary, secondary },
        avgGen: prestigeToAvgGen(prestige),
        budget: prestigeToBudget(prestige, league.wealth),
      });
    }
  }
  return clubs;
}

export const CLUBS: ClubDef[] = buildClubs();

const CLUB_INDEX: Record<string, ClubDef> = Object.fromEntries(CLUBS.map((c) => [c.id, c]));
if (Object.keys(CLUB_INDEX).length !== CLUBS.length) {
  throw new Error('Identifiants de clubs dupliqués dans clubs.ts');
}

export function getClub(id: string): ClubDef {
  const club = CLUB_INDEX[id];
  if (!club) throw new Error(`Club inconnu : ${id}`);
  return club;
}

export function findClub(id: string | null | undefined): ClubDef | undefined {
  return id ? CLUB_INDEX[id] : undefined;
}

export function getClubsByLeague(leagueId: string): ClubDef[] {
  return CLUBS.filter((c) => c.leagueId === leagueId).sort((a, b) => b.prestige - a.prestige);
}

/** Rivalités historiques (derbys) : utilisées pour l'arc « Loyauté vs Trahison ». */
export const DERBIES: Array<[string, string, string]> = [
  ['psg', 'marseille', 'Le Classique'],
  ['lyon', 'saint-etienne', 'Le Derby du Rhône'],
  ['lille', 'lens', 'Le Derby du Nord'],
  ['nice', 'monaco', 'Le Derby de la Côte d\'Azur'],
  ['nantes', 'rennes', 'Le Derby de l\'Ouest'],
  ['liverpool', 'everton', 'Le Derby de la Mersey'],
  ['man-united', 'man-city', 'Le Derby de Manchester'],
  ['arsenal', 'tottenham', 'Le Derby du Nord de Londres'],
  ['chelsea', 'tottenham', 'Le Derby de Londres'],
  ['sheffield-utd', 'sheffield-wed', 'Le Derby de la Steel City'],
  ['real-madrid', 'barcelona', 'El Clásico'],
  ['real-madrid', 'atletico', 'El Derbi Madrileño'],
  ['barcelona', 'espanyol', 'El Derbi Barceloní'],
  ['betis', 'sevilla', 'El Gran Derbi'],
  ['athletic', 'real-sociedad', 'El Derbi Vasco'],
  ['celta', 'deportivo', 'O Derbi Galego'],
  ['inter', 'milan', 'Il Derby della Madonnina'],
  ['roma', 'lazio', 'Il Derby della Capitale'],
  ['juventus', 'torino', 'Il Derby della Mole'],
  ['juventus', 'inter', "Il Derby d'Italia"],
  ['genoa', 'sampdoria', 'Il Derby della Lanterna'],
  ['dortmund', 'schalke', 'Le Revierderby'],
  ['bayern', 'dortmund', 'Der Klassiker'],
  ['hamburg', 'werder', 'Le Nordderby'],
  ['koln', 'gladbach', 'Le Derby rhénan'],
  ['ajax', 'feyenoord', 'De Klassieker'],
  ['ajax', 'psv', 'Le Choc des Titans'],
  ['club-brugge', 'anderlecht', 'Le Topper'],
  ['club-brugge', 'cercle', 'Le Derby de Bruges'],
  ['standard', 'anderlecht', 'Le Clasico belge'],
  ['al-hilal', 'al-nassr', 'Le Derby de Riyad'],
  ['al-ittihad', 'al-ahli', 'Le Derby de Djeddah'],
  ['la-galaxy', 'lafc', 'El Tráfico'],
  ['seattle', 'portland', 'La Cascadia Cup'],
];

export function getDerbyRivals(clubId: string): Array<{ clubId: string; name: string }> {
  return DERBIES.filter(([a, b]) => a === clubId || b === clubId).map(([a, b, name]) => ({
    clubId: a === clubId ? b : a,
    name,
  }));
}
