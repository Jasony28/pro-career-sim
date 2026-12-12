import type { NamePool } from '../store/types';

/** Réservoirs de prénoms/noms utilisés pour générer coéquipiers, concurrents et staff. */
export const NAME_POOLS: Record<NamePool, { first: string[]; last: string[] }> = {
  fr: {
    first: ['Lucas', 'Hugo', 'Théo', 'Nathan', 'Enzo', 'Maxime', 'Louis', 'Antoine', 'Clément', 'Romain', 'Kylian', 'Mathis', 'Yanis', 'Bastien', 'Quentin', 'Jules', 'Adrien', 'Florian'],
    last: ['Martin', 'Bernard', 'Dubois', 'Lefèvre', 'Moreau', 'Laurent', 'Garnier', 'Rousseau', 'Fontaine', 'Chevalier', 'Mercier', 'Blanc', 'Guerin', 'Faure', 'Roux', 'Perrin', 'Lemaire', 'Girard'],
  },
  en: {
    first: ['Jack', 'Harry', 'Oliver', 'George', 'Charlie', 'James', 'Mason', 'Declan', 'Jude', 'Phil', 'Marcus', 'Callum', 'Reece', 'Ben', 'Kieran', 'Conor', 'Tyler', 'Jordan'],
    last: ['Smith', 'Walker', 'Taylor', 'Brown', 'Wilson', 'Clarke', 'Hughes', 'Wright', 'Harrison', 'Stones', 'Palmer', 'Mitchell', 'Barnes', 'Hall', 'Cooper', 'Ward', 'Bennett', 'Shaw'],
  },
  es: {
    first: ['Pablo', 'Sergio', 'Álvaro', 'Dani', 'Iker', 'Marcos', 'Javi', 'Raúl', 'Unai', 'Mikel', 'Adrián', 'Hugo', 'Pedro', 'Rodrigo', 'Nico', 'Fermín', 'Diego', 'Carlos'],
    last: ['García', 'Fernández', 'López', 'Martínez', 'Sánchez', 'Pérez', 'Gómez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno', 'Navarro', 'Torres', 'Romero', 'Iglesias', 'Ortega', 'Castillo', 'Vidal'],
  },
  it: {
    first: ['Lorenzo', 'Federico', 'Alessandro', 'Matteo', 'Davide', 'Nicolò', 'Giacomo', 'Andrea', 'Riccardo', 'Gianluca', 'Sandro', 'Marco', 'Simone', 'Francesco', 'Tommaso', 'Pietro'],
    last: ['Rossi', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'Esposito', 'Barella', 'Mancini', 'Lombardi', 'Moretti', 'Ferrara'],
  },
  de: {
    first: ['Lukas', 'Leon', 'Jonas', 'Florian', 'Niklas', 'Kai', 'Julian', 'Felix', 'Tim', 'Maximilian', 'Jamal', 'Joshua', 'Leroy', 'Serge', 'Robin', 'Marc'],
    last: ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Wagner', 'Becker', 'Hoffmann', 'Koch', 'Richter', 'Klein', 'Wolf', 'Neumann', 'Schwarz', 'Braun', 'Krüger'],
  },
  nl: {
    first: ['Daan', 'Sem', 'Lars', 'Jesse', 'Thijs', 'Bram', 'Ruben', 'Stijn', 'Frenkie', 'Virgil', 'Cody', 'Xavi', 'Joey', 'Wout', 'Arne', 'Youri'],
    last: ['de Jong', 'Jansen', 'de Vries', 'van den Berg', 'Bakker', 'Visser', 'Smit', 'Meijer', 'Mulder', 'de Boer', 'Peeters', 'Maes', 'Claes', 'Willems', 'Vermeulen', 'Janssens'],
  },
  pt: {
    first: ['João', 'Rúben', 'Bernardo', 'Diogo', 'Rafael', 'Gonçalo', 'Nuno', 'Vitinha', 'Pedro', 'Francisco', 'Tiago', 'André'],
    last: ['Silva', 'Santos', 'Ferreira', 'Pereira', 'Costa', 'Oliveira', 'Rodrigues', 'Martins', 'Sousa', 'Neves', 'Cancelo', 'Mendes'],
  },
  br: {
    first: ['Gabriel', 'Vinícius', 'Rodrygo', 'Lucas', 'Matheus', 'Bruno', 'Thiago', 'Endrick', 'Raphinha', 'Éder', 'Marquinhos', 'Felipe'],
    last: ['Souza', 'Lima', 'Carvalho', 'Alves', 'Ribeiro', 'Barbosa', 'Gomes', 'Martinelli', 'Paquetá', 'Moura', 'Araújo', 'Teixeira'],
  },
  ar: {
    first: ['Lautaro', 'Julián', 'Enzo', 'Alexis', 'Nahuel', 'Rodrigo', 'Gonzalo', 'Facundo', 'Thiago', 'Valentín', 'Emiliano', 'Nicolás'],
    last: ['González', 'Rodríguez', 'Fernández', 'Álvarez', 'Romero', 'Acuña', 'Paredes', 'Otamendi', 'Molina', 'Correa', 'Medina', 'Suárez'],
  },
  maghreb: {
    first: ['Achraf', 'Youssef', 'Hakim', 'Sofiane', 'Riyad', 'Ismaël', 'Amine', 'Nabil', 'Bilal', 'Rayan', 'Ilyes', 'Anass', 'Karim', 'Mehdi'],
    last: ['Benali', 'El Amrani', 'Bensaïd', 'Mahrez', 'Bounou', 'Aguerd', 'Ziyech', 'Bennacer', 'Ounahi', 'Mazraoui', 'Saïss', 'Haddad', 'Belkacem', 'Brahimi'],
  },
  afr: {
    first: ['Moussa', 'Ibrahima', 'Sadio', 'Kalidou', 'Seko', 'Yves', 'Franck', 'Wilfried', 'Pape', 'Cheikh', 'Victor', 'Samuel', 'Amadou', 'Ousmane'],
    last: ['Diallo', 'Traoré', 'Koné', 'Diop', 'Ndiaye', 'Camara', 'Sarr', 'Kessié', 'Bamba', 'Mendy', 'Gueye', 'Coulibaly', 'Touré', 'Mbeki'],
  },
  gulf: {
    first: ['Salem', 'Fahad', 'Saud', 'Abdullah', 'Mohammed', 'Nawaf', 'Yasser', 'Firas', 'Hattan', 'Sultan', 'Ali', 'Khalid'],
    last: ['Al-Dawsari', 'Al-Shahrani', 'Al-Faraj', 'Al-Buraikan', 'Al-Owais', 'Al-Ghannam', 'Kanno', 'Al-Malki', 'Al-Bulayhi', 'Al-Shehri', 'Al-Hassan', 'Al-Qahtani'],
  },
  us: {
    first: ['Christian', 'Tyler', 'Weston', 'Gio', 'Josh', 'Brenden', 'Ricardo', 'Folarin', 'Sergiño', 'Tim', 'Chris', 'Antonee'],
    last: ['Johnson', 'Miller', 'Davis', 'Anderson', 'Thomas', 'Jackson', 'White', 'Robinson', 'Turner', 'Adams', 'Reyna', 'McKennie'],
  },
  slav: {
    first: ['Luka', 'Ivan', 'Marko', 'Mateo', 'Josip', 'Dušan', 'Robert', 'Piotr', 'Jakub', 'Nikola', 'Sergej', 'Filip'],
    last: ['Modrić', 'Kovačić', 'Perišić', 'Gvardiol', 'Vlahović', 'Milinković', 'Lewandowski', 'Zieliński', 'Kowalski', 'Jović', 'Petrović', 'Nowak'],
  },
};
