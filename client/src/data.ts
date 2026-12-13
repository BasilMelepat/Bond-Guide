export type Kind = 'postcard' | 'intel' | 'memento' | 'card' | 'legacy';

export interface Chapter {
  readonly id: string;
  readonly number: number;
  readonly name: string;
  readonly type: 'Gameplay' | 'Cutscene';
  /** Number of the main chapter this sub-mission belongs to; undefined for main chapters. */
  readonly parent?: number;
  /** IGN's chapter label: "Prologue", "Chapter 1" … (main chapters only). */
  readonly label?: string;
}

export interface Collectible {
  readonly id: string;
  readonly kind: Kind;
  readonly name: string;
  readonly chapter: number;
  readonly checkpoint: string;
  readonly hint: string;
}

export interface Trophy {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly grade: 'Platinum' | 'Gold' | 'Silver' | 'Bronze';
  readonly group: 'Story' | 'Collectibles' | 'Combat' | 'TacSim';
}

export const KIND_META: Record<Kind, { label: string; total: number; trophy: string }> = {
  postcard: { label: 'Postcards', total: 10, trophy: 'The World Is Not Enough' },
  intel: { label: 'Intel (MI6 Files)', total: 23, trophy: 'For Your Eyes Only' },
  memento: { label: 'Mementos', total: 14, trophy: 'Recovered Assets' },
  card: { label: 'Playing Cards', total: 36, trophy: 'Casino Royale' },
  legacy: { label: 'Legacy Items', total: 9, trophy: 'A Legacy of Spycraft' },
};

const ch = (number: number, name: string, type: Chapter['type'], parent?: number): Chapter => ({
  id: `ch-${number}`,
  number,
  name,
  type,
  parent,
});

/**
 * Missions in play order, following IGN's guide: a Prologue plus 10 chapters, 18 missions once sub-missions are
 * counted. Numbers are stable ids (progress is stored against them), not display numbers; `parent` links a
 * sub-mission to its chapter.
 */
const MISSIONS: readonly Chapter[] = [
  ch(1, 'Against the Odds', 'Gameplay'),
  ch(2, "In His Majesty's Secret Service", 'Cutscene', 1),
  ch(3, "The Needle's Eye", 'Gameplay'),
  ch(4, 'The Heart of the Matter', 'Cutscene', 3),
  ch(5, 'A New Home', 'Gameplay', 3),
  ch(6, 'A Night Out', 'Gameplay'),
  ch(7, 'A Matter of Considerable Delicacy', 'Cutscene', 6),
  ch(8, 'All the Time in the World', 'Gameplay'),
  ch(9, 'Out of the Ashes', 'Cutscene', 8),
  ch(10, 'The Past Never Dies', 'Gameplay'),
  ch(18, 'Beyond the Grave', 'Gameplay'),
  ch(11, 'Uninvited', 'Gameplay'),
  ch(12, 'Knightfall', 'Gameplay'),
  ch(13, 'Going Old School', 'Cutscene', 12),
  ch(14, 'Time to Die', 'Gameplay'),
  ch(15, 'Man of the Hour', 'Cutscene', 14),
  ch(16, 'Wave of the Future', 'Gameplay'),
  ch(17, 'For England', 'Gameplay'),
];

let chapterIndex = -1;
export const CHAPTERS: readonly Chapter[] = MISSIONS.map((m) =>
  m.parent === undefined ? { ...m, label: ++chapterIndex === 0 ? 'Prologue' : `Chapter ${chapterIndex}` } : m,
);

/** Main chapters in play order (the Prologue and Chapters 1–10). Locking works on these only. */
export const MAIN_CHAPTERS: readonly Chapter[] = CHAPTERS.filter((c) => c.parent === undefined);

export const subMissionsOf = (chapter: Chapter): readonly Chapter[] =>
  CHAPTERS.filter((c) => c.parent === chapter.number);

/** The main chapter a mission (main or sub) belongs to. */
export const mainChapterOf = (missionNumber: number): Chapter => {
  const mission = CHAPTERS.find((c) => c.number === missionNumber);
  const main = MAIN_CHAPTERS.find((c) => c.number === (mission?.parent ?? missionNumber));
  if (!main) throw new Error(`Unknown mission ${missionNumber}`);
  return main;
};

/** Short chapter label for collectible rows: "Prologue", "Ch 1" … */
export const shortChapterLabel = (missionNumber: number): string => {
  const { label = '' } = mainChapterOf(missionNumber);
  return label.replace('Chapter ', 'Ch ');
};

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// [kind, name, chapter, checkpoint, hint]
type Row = readonly [Kind, string, number, string, string];

const ROWS: readonly Row[] = [
  // Postcards (10)
  ['postcard', 'Iceland', 1, '06 Central Camp', 'Container B2 after a stealth takedown, on the guard’s table.'],
  ['postcard', 'Malta', 3, '01 Basic Training', 'Folding table in the training arena, near the water bottles.'],
  ['postcard', 'Slovakia', 8, '07 Accessing Room 206', 'Pickpocket the maid for the 205 keycard, then check the nightstand.'],
  ['postcard', 'Mauritania', 10, '03 Black Market', 'Laser Strap (from Out of the Ashes) required: cut the padlocked gate; postcard on table inside.'],
  ['postcard', 'Kensington', 11, '06 Security Office', 'On the table inside the CCTV room.'],
  ['postcard', 'City of London', 12, '02 Executive 1st Floor', 'Balcony window with Greenway; among the bottles on the table.'],
  ['postcard', 'Vietnam', 14, '05 The Three Targets', 'Small table by the bar while talking to Ellis White.'],
  ['postcard', 'Q-Lab', 15, '04 The Betrayal', 'Climb lockers in Q-01 gym, cross the ledge, check the hallway table.'],
  ['postcard', 'Antarctica', 16, '16 Safety Off', 'On a cart near a window on the way to Hyperion.'],
  ['postcard', 'MI6', 17, '06 Backstairs', 'On the floor between the shelves after grabbing the earpiece.'],
  // Intel (23)
  ['intel', 'Workshop Notice (Selina Tan)', 4, '04 Q-Lab', 'Small table near two scientists in the room where you meet Q.'],
  ['intel', 'Recruit Stats (00 Recruits)', 4, '04 Q-Lab', 'Computer terminal in Stress Testing area, behind the SUV.'],
  ['intel', 'Family Photo (Lennox Monroe)', 5, '01 Home', 'Mini cupboard in the penthouse living room corner.'],
  ['intel', 'Dress Box (Cressida Bright)', 5, '01 Home', 'Gift box on the bed in Cressida’s room.'],
  ['intel', 'Arrowhead Report', 7, '07 Operations', 'Opposite Moneypenny’s pod; red file under the TV screen.'],
  ['intel', '009 Profile', 7, '08 Master Manipulator', 'Manila folder on Moneypenny’s desk before her briefing.'],
  ['intel', 'Facial Composite (Murto twins)', 9, '05 Talk to Moneypenny', 'Desk in right-hand corner of Operations after exiting the elevator.'],
  ['intel', 'Delivery Box (Bawma)', 10, '03 Black Market', 'Market stall near the shooting range.'],
  ['intel', 'Photo of Greenway', 10, '08 Examine the Crime Scene', 'Next to the head statue in the back room of 009’s boat.'],
  ['intel', 'Bond Family Photo', 11, '02 Back Home', 'Nightstand in Bond’s bedroom.'],
  ['intel', 'Webb Industries Press Pack', 11, '05 Get Upstairs', 'Distract the guard and bluff into the press room at the gala.'],
  ['intel', 'Security Notice (Stephen Bright)', 11, '06 Security Office', 'Center of the conference room table, second floor.'],
  ['intel', 'Wooden Spoon (Roger Finch)', 12, '02 Executive 1st Floor', 'Display piece in Finch’s office (Office Keycard).'],
  ['intel', 'Employment Contract (Isola Vale)', 12, '02 Executive 1st Floor', 'Paper left of the computer in Damian’s office.'],
  ['intel', 'Psych Profile (Damien Webb)', 12, '03 The Penthouse', 'Shelf under the statues, back-right corner of the penthouse.'],
  ['intel', 'Driving Gloves (Q)', 13, '04 In the Zone', 'Desk to the right after meeting Q.'],
  ['intel', 'Keynote Presentation (Theresa Lorca)', 14, '05 The Three Targets', 'Ground near the pool loungers after the Lorca cutscene.'],
  ['intel', 'Caliban Profile', 14, '07 Suit Up', 'Living room desk after the bowtie minigame.'],
  ['intel', 'Gun Case (Riptide)', 14, '15 Tracking Damien', 'Black case on cables after the quarry sniper section.'],
  ['intel', 'Q’s Photo (Rhys Beckett)', 15, '04 The Betrayal', 'Q-03 Stress Testing furnace room; cabinet code 4397 (car licence plate).'],
  ['intel', 'M Profile', 16, '12 Operations Department', 'Desk near the vent exit in the security room.'],
  ['intel', 'Webb’s Manuscript', 16, '12 Operations Department', 'Chair on the rock by the cat statue you need to move.'],
  ['intel', 'Moneypenny’s Wallet', 17, '10 Utility Tunnels I', 'Inside the fan vent, on a rusted pipe before the ladder.'],
  // Mementos (14)
  ['memento', 'Satellite Part', 1, '06 Central Camp', 'Computer desk inside container G9.'],
  ['memento', 'Cocktail Napkin', 6, '05 Get Upstairs', 'Fourth shelf of the central bar counter.'],
  ['memento', 'Pillow Mint', 8, '03 The Game Is On', 'Wooden cupboard in Staff-Only room (pickpocket a staffer for the key).'],
  ['memento', 'Championship Badge', 8, '03 The Game Is On', 'On a container near a locked door, backstage of the chess match.'],
  ['memento', 'Pirate Grillz', 10, '03 Black Market', 'Merchant in white shirt and cap under red umbrella (needs $100K).'],
  ['memento', 'Crocodile Tooth', 18, '09 Leaving Aleph', 'Crate beside the Land Rover Defender before boarding.'],
  ['memento', 'Anniversary Pin', 11, '05 Get Upstairs', 'Cart shelf in the cloak room after distracting the guard.'],
  ['memento', 'Tero Murto Locket', 11, '07 Basement', 'Room 4 Restoration table; keycard from metal box in same basement after boss.'],
  ['memento', 'Office Toy', 12, '02 Executive 1st Floor', 'Table in front of a painting in the office.'],
  ['memento', 'Diving Watch', 14, '07 Suit Up', 'Nightstand in your villa bedroom.'],
  ['memento', 'Niko Murto Locket', 15, '02 Stand Down', 'Corner of desk down the mini stairs after the Moneypenny cutscene.'],
  ['memento', 'Snow Globe', 16, '04 The Gatehouse', 'Far end of reception desk where you collect ID Wristbands.'],
  ['memento', 'Robot Keychain', 16, '19 Silo Entrance', 'Podium next to the projector screen in the conference room.'],
  ['memento', 'Dashboard Toy', 17, '14 Q Lab Showdown', 'Coffee table with scattered papers on the way to Valhalla keys.'],
  // Playing cards (36)
  ['card', '7 of Acorns', 1, '04 Deployment Camp', 'Shelves under the tube light after the car crash.'],
  ['card', 'Under of Acorns', 5, '02 Advanced Training', 'Ledge ahead after hacking the training gate.'],
  ['card', '7 of Roses', 5, '10 Search the Compound', 'Pallet stack inside the large double-door room.'],
  ['card', 'Ober of Bells', 6, '05 Get Upstairs', 'On a pipe you cross behind the disco room.'],
  ['card', 'Ace of Acorns', 8, '02 In Position', 'By the railings after going up the stairs and back down.'],
  ['card', 'Ober of Shields', 8, '03 The Game Is On', 'One of the dining tables upstairs in the hotel.'],
  ['card', '6 of Roses', 8, '03 The Game Is On', 'Manager’s Office safe, code 1952.'],
  ['card', '6 of Acorns', 8, '08 Delivery Area', 'Terrace table beyond the blue power cable corridor.'],
  ['card', '7 of Bells', 8, '10 The Vanishing', 'Crate in the cellar after the dining room puzzle.'],
  ['card', '6 of Bells', 10, '02 Arriving at Aleph', 'Inside the Black Market bathroom.'],
  ['card', '9 of Acorns', 10, '03 Black Market', 'Market fish tank; break glass with Laser Strap.'],
  ['card', 'Ober of Acorns', 10, '03 Black Market', 'Locked cabinet behind a truck at the padlocked gate.'],
  ['card', 'Ace of Roses', 10, '03 Black Market', 'Corner room box on the Fight Club rooftop.'],
  ['card', 'Banner of Shields', 10, '07 Find 009', 'Table surrounded by flower pots on 009’s ship.'],
  ['card', '6 of Shields', 18, '10 Find a Way Inside the Shipwreck', 'Barrel on the far side of the wreck.'],
  ['card', '8 of Acorns', 11, '04 Gala Entrance', 'Stone bench beside the gala reception desk.'],
  ['card', 'Ober of Roses', 11, '05 Get Upstairs', 'White box upstairs from the guarded cloakroom.'],
  ['card', 'King of Shields', 11, '09 Storage Room', 'Table behind you after freeing yourself from Isola’s escape.'],
  ['card', '8 of Roses', 11, '09 Storage Room', 'Table immediately right after the balcony crossing.'],
  ['card', '9 of Shields', 11, '10 The Courtyard', 'Maintenance room via piano-room vent; padlock code 3256 (or Laser Strap).'],
  ['card', 'Banner of Roses', 12, '02 Executive 1st Floor', 'Maintenance Room ceiling vent, Perch level 2 (Laser Strap).'],
  ['card', 'Banner of Bells', 12, '02 Executive 1st Floor', 'Billiard table in the room Greenway unlocks.'],
  ['card', '7 of Shields', 12, '02 Executive 1st Floor', 'Einstein’s office desk; hack from Bohr’s office.'],
  ['card', 'King of Acorns', 12, '02 Executive 1st Floor', 'Balcony tables opened with the Security Access Key.'],
  ['card', 'Under of Shields', 12, '09 Cargo Floor', 'Crate in the small storage room below the flight deck.'],
  ['card', 'Banner of Acorns', 14, '03 A Package from Q', 'Villa bathroom near the main sink.'],
  ['card', '8 of Shields', 14, '05 The Three Targets', 'On a lantern by the Ocean View bar platform.'],
  ['card', '9 of Roses', 14, '05 The Three Targets', 'Left shelf of storage room (pickpocket the phone caller’s key).'],
  ['card', 'Under of Bells', 14, '05 The Three Targets', 'Bathroom floor in Hung Villa where you meet Ramon Hernandez.'],
  ['card', 'King of Roses', 14, '05 The Three Targets', 'Counter of the Lotus Bar.'],
  ['card', 'Under of Roses', 16, '03 The Gantries', 'Crate at end of hallway before the scaffolds.'],
  ['card', 'Ace of Bells', 16, '04 The Gatehouse', 'Sofa with two sleeping NPCs after the cable car.'],
  ['card', '9 of Bells', 16, '08 Robotics Department', 'Inside a box by the Utility door.'],
  ['card', 'King of Bells', 17, '03 Null Space', 'Table in the room past the injured lady.'],
  ['card', 'Ace of Shields', 17, '08 Moneypenny’s Pod', 'Moneypenny’s desk after breaching the door.'],
  ['card', '8 of Bells', 17, '12 THEIA', 'Table after clearing enemies post-elevator.'],
  // Legacy items (9)
  ['legacy', 'Cruciform Key', 1, '06 Central Camp', 'Shelf next to the TV inside container F8.'],
  ['legacy', 'Dagger Shoes', 7, '03 Field Equipment', 'Table in the Q-07 Wearables section of Q-Lab.'],
  ['legacy', 'Chess Biography', 8, '03 The Game Is On', 'Table beside two NPCs on the lower floor.'],
  ['legacy', 'ATAC Device', 10, '03 Black Market', 'Crate on the metal beam below the signal tower.'],
  ['legacy', 'Concert Poster', 11, '05 Get Upstairs', 'Table on the right inside the gala cafe.'],
  ['legacy', 'Blades Club Badge', 12, '03 The Penthouse', 'Table in front of the bar in Webb’s penthouse.'],
  ['legacy', 'Tarot Deck', 14, '05 The Three Targets', 'Ramon Hernandez’s bedroom nightstand.'],
  ['legacy', 'Trilby Hat', 15, '04 The Betrayal', 'Changing room near the Q-Lab elevator.'],
  ['legacy', 'Jaws Design Specs', 16, '08 Robotics Department', 'Crate down the left corridor of the 54th floor.'],
];

export const COLLECTIBLES: readonly Collectible[] = ROWS.map(([kind, name, chapter, checkpoint, hint]) => ({
  id: `${kind}-${chapter}-${slug(name)}`,
  kind,
  name,
  chapter,
  checkpoint,
  hint,
}));

/** Collectibles in chapter order (play order, per IGN); order within a chapter follows the kind order above. */
export const COLLECTIBLES_BY_CHAPTER: readonly Collectible[] = COLLECTIBLES.map((c, index) => ({
  c,
  index,
  chapterIndex: MAIN_CHAPTERS.indexOf(mainChapterOf(c.chapter)),
}))
  .sort((a, b) => a.chapterIndex - b.chapterIndex || a.index - b.index)
  .map(({ c }) => c);

const t = (
  n: number,
  group: Trophy['group'],
  grade: Trophy['grade'],
  name: string,
  description: string,
): Trophy => ({ id: `tr-${n}`, group, grade, name, description });

export const TROPHIES: readonly Trophy[] = [
  t(2, 'Story', 'Bronze', 'Icebreaker', 'Survive the helicopter crash (end of Against the Odds)'),
  t(3, 'Story', 'Bronze', 'From Malta with love', 'Complete training in Malta (after A New Home)'),
  t(4, 'Story', 'Bronze', 'Shaken not stirred', 'First assignment at the nightclub (after A Night Out)'),
  t(5, 'Story', 'Bronze', 'I expect you to die', 'Survive the hotel explosion (All the Time in the World)'),
  t(6, 'Story', 'Silver', 'Skyfall', 'Jump out of a plane in Slovakia (end of All the Time in the World)'),
  t(7, 'Story', 'Bronze', 'Win, lose or die', 'Win the auction (The Past Never Dies)'),
  t(8, 'Story', 'Bronze', 'Nobody lives forever', 'Find 009’s body (The Past Never Dies)'),
  t(9, 'Story', 'Silver', 'Trigger Mortis', 'Escape the ambush alive (end of The Past Never Dies)'),
  t(10, 'Story', 'Bronze', 'A hard man to kill', 'Survive an assassination attempt (Uninvited)'),
  t(11, 'Story', 'Silver', 'You only live twice', 'Defeat the assassin (Uninvited)'),
  t(12, 'Story', 'Bronze', 'Agent under fire', 'Escape in the bin lorry (end of Uninvited)'),
  t(13, 'Story', 'Bronze', 'All time high', 'Infiltrate Nicholas Webb’s penthouse (Knightfall)'),
  t(14, 'Story', 'Silver', 'No time to die', 'Escape by helicopter (end of Knightfall)'),
  t(15, 'Story', 'Bronze', 'Double or die', 'Save Theresa Lorca (Time to Die)'),
  t(16, 'Story', 'Silver', 'You know my name', 'Defeat Damien Webb (end of Time to Die)'),
  t(17, 'Story', 'Bronze', 'Solo', 'Leave MI6 as a rogue agent (end of Man of the Hour)'),
  t(18, 'Story', 'Silver', 'The writing is on the wall', 'Catch Isola (end of Wave of the Future)'),
  t(19, 'Story', 'Gold', 'For king and country', 'Defend MI6 (end of For England)'),
  t(20, 'Collectibles', 'Silver', 'The world is not enough', 'Collect all 10 postcards'),
  t(21, 'Collectibles', 'Silver', 'For your eyes only', 'Unlock all 23 MI6 files'),
  t(22, 'Collectibles', 'Silver', 'Recovered assets', 'Collect all 14 mementos'),
  t(23, 'Collectibles', 'Silver', 'Casino Royale', 'Collect all 36 playing cards'),
  t(24, 'Collectibles', 'Gold', 'A collector’s habit', 'Find all 92 collectibles'),
  t(38, 'Collectibles', 'Silver', 'A legacy of spycraft', 'Discover all 9 legacy items'),
  t(25, 'Combat', 'Bronze', 'Soft landing', 'Tackle an enemy over a ledge (hold R2; e.g. A New Home, Search the Compound)'),
  t(26, 'Combat', 'Bronze', 'Sleight of hand', 'Shoot a weapon from an enemy’s hand (The Needle’s Eye training)'),
  t(27, 'Combat', 'Bronze', 'Positively shocking', 'Make an enemy taser another (e.g. All the Time in the World, The Laundry)'),
  t(28, 'Combat', 'Bronze', 'Short fuse', 'Shoot an enemy mid grenade-throw (e.g. The Past Never Dies, Ambush)'),
  t(29, 'Combat', 'Bronze', 'He’ll live', 'Kill an enemy with a final leg shot'),
  t(30, 'Combat', 'Bronze', 'Firestarter', 'Push an enemy into a fire extinguisher (e.g. All the Time in the World, The Laundry)'),
  t(31, 'Combat', 'Bronze', 'Damp squib', 'Hack a grenade before it explodes (Q-Watch)'),
  t(32, 'Combat', 'Bronze', 'Disarming personality', 'Disarm an enemy with the Laser Strap (unlocked in Out of the Ashes)'),
  t(33, 'Combat', 'Bronze', 'Always have an exit plan', 'Use a gadget to escape a confrontation (gadgets from The Heart of the Matter)'),
  t(34, 'TacSim', 'Silver', 'What if…?', 'Complete an Operation in TacSim (online; after story)'),
  t(35, 'TacSim', 'Silver', 'A change of pace', 'Complete an Escalation in TacSim (online; after A Night Out)'),
  t(36, 'TacSim', 'Silver', 'Keep moving forward', 'Achieve clearance level 3 (may delay or need level 4)'),
  t(37, 'TacSim', 'Gold', 'The readiness is all', 'Beat tier 3 of an Escalation in TacSim'),
];

/** Story trophies earned by finishing a chapter, keyed by chapter number. */
export const CHAPTER_TROPHIES: Readonly<Record<number, readonly string[]>> = {
  1: ['tr-2'],
  5: ['tr-3'],
  6: ['tr-4'],
  8: ['tr-5', 'tr-6'],
  10: ['tr-7', 'tr-8', 'tr-9'],
  11: ['tr-10', 'tr-11', 'tr-12'],
  12: ['tr-13', 'tr-14'],
  14: ['tr-15', 'tr-16'],
  15: ['tr-17'],
  16: ['tr-18'],
  17: ['tr-19'],
};

export const PLATINUM: Trophy = t(1, 'Story', 'Platinum', 'The name’s Bond. James Bond', 'Earn all other trophies');

export const ALL_ITEM_IDS: readonly string[] = [
  ...CHAPTERS.map((c) => c.id),
  ...COLLECTIBLES.map((c) => c.id),
  ...TROPHIES.map((x) => x.id),
];

export interface DlcItem {
  readonly id: string;
  readonly name: string;
  readonly hint: string;
  readonly tag?: string;
}

export interface Dlc {
  readonly id: string;
  readonly name: string;
  readonly status: 'released' | 'upcoming';
  readonly release: string;
  readonly price: string;
  readonly blurb: string;
  readonly items: readonly DlcItem[];
}

/** DLC progress is tracked separately and is not part of the overall completion total. */
export const DLCS: readonly Dlc[] = [
  {
    id: 'extended-operations',
    name: 'Extended Operations',
    status: 'released',
    release: '1 Oct 2026 · update 1.3.0',
    price: 'Free',
    blurb: 'Free update adding New Game Plus, 00 difficulty, Photo Mode and new TacSim content.',
    items: [
      { id: 'dlc-eo-ngplus', name: 'New Game Plus', hint: 'Unlocks after the campaign. Change outfits from the journal and swap gadgets mid-mission.' },
      { id: 'dlc-eo-00', name: '“00” difficulty', hint: 'Unlocks after the campaign. Enemies spot you faster and hit harder; gadget resources restore less.' },
      { id: 'dlc-eo-photo', name: 'Photo Mode', hint: 'Camera settings, overlays, filters, effects and poses.' },
      { id: 'dlc-eo-valhalla', name: 'Valhalla Protocol', hint: 'TacSim activity: drive the Aston Martin Valhalla in Slovakia with machine guns and missiles for a high score.', tag: 'TacSim' },
      { id: 'dlc-eo-jungle', name: 'Jungle Heist', hint: 'TacSim operation: return to The Pearl Hotel in Vietnam and retrieve documents from a villa safe.', tag: 'TacSim' },
      { id: 'dlc-eo-storm', name: 'Storm 12 Gauge', hint: 'TacSim weapon. Clearance Level 20, 6000 Intel.', tag: 'Weapon' },
      { id: 'dlc-eo-squire', name: 'Squire Marksman Rifle', hint: 'TacSim weapon. Clearance Level 18, 4000 Intel.', tag: 'Weapon' },
      { id: 'dlc-eo-outfits', name: 'TacSim outfits', hint: 'Observant Spy, Leisure Beam and First Class. Unlocked by default.', tag: 'Outfit' },
      { id: 'dlc-eo-jack', name: 'Pet Jack the Bulldog', hint: 'At MI6 HQ, next to Dr. Selina Tan’s TacSim area.' },
      { id: 'dlc-eo-grey', name: 'Grey Standard outfit', hint: 'Needed an IOI Account link by 1 Nov 2026. That window has closed, so it may no longer be obtainable.', tag: 'Limited' },
      { id: 'dlc-eo-twitch', name: 'Twitch Drop: One More', hint: 'Ran 1–16 Oct 2026 and has ended.', tag: 'Ended' },
    ],
  },
  {
    id: 'crown-of-aleph',
    name: 'Crown of Aleph',
    status: 'upcoming',
    release: 'February 2027',
    price: 'Free',
    blurb: 'New story mission after the campaign, Bond’s first as a 00 agent. Bawma asks MI6 for help and offers a lead on Isola Vale. Exact date, platforms and trophies not announced.',
    items: [{ id: 'dlc-coa-mission', name: 'Complete Crown of Aleph', hint: 'Lenny Kravitz returns as Bawma; Doja Cat joins as NeeNee, Bond’s handler for the mission.' }],
  },
];

export const DLC_ITEM_IDS: readonly string[] = DLCS.flatMap((dlc) => dlc.items.map((item) => item.id));
