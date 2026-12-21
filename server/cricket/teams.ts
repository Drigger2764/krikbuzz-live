export interface TeamSquad {
  name: string;
  shortName: string;
  players: string[]; // 11 players in batting order; bowlers typically index 6..10 + all-rounders 4..5
  bowlers: string[]; // 5 designated bowlers rotated through the 20 overs
}

export const TEAM_MARINERS: TeamSquad = {
  name: 'Mumbai Mariners',
  shortName: 'MUM',
  players: [
    'Aarav Kulkarni',
    'Dev Sharma',
    'Rohan Deshmukh',
    'Kunal Nair',
    'Vikramaditya Rao',
    'Siddharth Joshi',
    'Harshvardhan Patel',
    'Nikhil Verma',
    'Pranav Iyer',
    'Sameer Khan',
    'Yashwant More',
  ],
  bowlers: [
    'Sameer Khan',
    'Yashwant More',
    'Pranav Iyer',
    'Nikhil Verma',
    'Harshvardhan Patel',
  ],
};

export const TEAM_STRIKERS: TeamSquad = {
  name: 'Bengaluru Strikers',
  shortName: 'BLR',
  players: [
    'Karthik Gowda',
    'Aditya Menon',
    'Shreyas Reddy',
    'Tanmay Bhat',
    'Rishabh Hegde',
    'Varun Shetty',
    'Anirudh Krishnan',
    'Gaurav Mishra',
    'Deepak Chahal',
    'Imran Qureshi',
    'Tushar Pandey',
  ],
  bowlers: [
    'Imran Qureshi',
    'Tushar Pandey',
    'Deepak Chahal',
    'Gaurav Mishra',
    'Anirudh Krishnan',
  ],
};

export const MATCH_SQUADS: Record<string, { teamA: TeamSquad; teamB: TeamSquad }> = {
  demo: {
    teamA: TEAM_MARINERS,
    teamB: TEAM_STRIKERS,
  },
  'upcoming-01': {
    teamA: {
      name: 'Chennai Kingsmen',
      shortName: 'CHN',
      players: [
        'Raghav Subramanian', 'Surya Venkat', 'Akash Pillai', 'Manoj Sundar', 'Tejas Natarajan',
        'Kiran Balaji', 'Ashwin Raj', 'Vivek Saravanan', 'Balu Murugan', 'Senthil Kumar', 'Pradeep Mani',
      ],
      bowlers: ['Senthil Kumar', 'Pradeep Mani', 'Balu Murugan', 'Vivek Saravanan', 'Ashwin Raj'],
    },
    teamB: {
      name: 'Kolkata Knightsmen',
      shortName: 'KOL',
      players: [
        'Subham Ghosh', 'Arjun Banerjee', 'Ritwik Sen', 'Soham Chatterjee', 'Debjit Roy',
        'Ankit Das', 'Sourav Bose', 'Mayank Sinha', 'Pritam Saha', 'Koushik Paul', 'Ranjan Dey',
      ],
      bowlers: ['Ranjan Dey', 'Koushik Paul', 'Pritam Saha', 'Mayank Sinha', 'Sourav Bose'],
    },
  },
  'completed-01': {
    teamA: {
      name: 'Jaipur Royals',
      shortName: 'JAI',
      players: [
        'Nitin Rathore', 'Harsh Singh', 'Kabir Sharma', 'Chirag Mehta', 'Lakshay Jain',
        'Omkar Chauhan', 'Piyush Soni', 'Ravi Gehlot', 'Bharat Saxena', 'Mohit Yadav', 'Sagar Kothari',
      ],
      bowlers: ['Mohit Yadav', 'Sagar Kothari', 'Bharat Saxena', 'Ravi Gehlot', 'Piyush Soni'],
    },
    teamB: {
      name: 'Hyderabad Sunrisers',
      shortName: 'HYD',
      players: [
        'Nikhil Reddy', 'Sai Krishna', 'Charan Teja', 'Pavan Kumar', 'Abhinav Rao',
        'Naveen Varma', 'Tarun Naidu', 'Vinay Prasad', 'Mahesh Babu', 'Srikanth Goud', 'Ajay Raju',
      ],
      bowlers: ['Ajay Raju', 'Srikanth Goud', 'Mahesh Babu', 'Vinay Prasad', 'Tarun Naidu'],
    },
  },
};

export function getShortTeamName(name: string): string {
  for (const pair of Object.values(MATCH_SQUADS)) {
    if (pair.teamA.name === name) return pair.teamA.shortName;
    if (pair.teamB.name === name) return pair.teamB.shortName;
  }
  return name.slice(0, 3).toUpperCase();
}
