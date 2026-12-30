import type { DialogueSequence, InventoryItem, NightmareBossId, ObjectiveData } from '../types';

export interface NightmareDoorInfo {
  id: NightmareBossId;
  numeral: string;
  bossName: string;
  location: string;
  difficulty: string;
  reward: string;
  accentHex: string;
  implemented: boolean;
}

export const NIGHTMARE_DOORS: NightmareDoorInfo[] = [
  {
    id: 'last_student',
    numeral: 'I',
    bossName: 'The Last Student',
    location: 'Abandoned Examination Block',
    difficulty: '2 / 10',
    reward: 'Echo Sense Upgrade',
    accentHex: '#d8b46e',
    implemented: true
  },
  {
    id: 'warden',
    numeral: 'II',
    bossName: 'The Warden',
    location: 'Abandoned College Hostel',
    difficulty: '3.5 / 10',
    reward: 'Sprint Stamina Upgrade',
    accentHex: '#c47b54',
    implemented: true
  },
  {
    id: 'drowned_professor',
    numeral: 'III',
    bossName: 'The Drowned Professor',
    location: 'Flooded Science Laboratory',
    difficulty: '5 / 10',
    reward: 'Pulse Break Upgrade',
    accentHex: '#4ea7c9',
    implemented: true
  },
  {
    id: 'puppet_master',
    numeral: 'IV',
    bossName: 'The Puppet Master',
    location: 'Abandoned Theatre & Workshop',
    difficulty: '6 / 10',
    reward: 'Mindflare Mastery',
    accentHex: '#d15a6a',
    implemented: true
  },
  {
    id: 'memory_eater',
    numeral: 'V',
    bossName: 'The Memory Eater',
    location: 'Infinite Library of Memories',
    difficulty: '7 / 10',
    reward: 'Advanced Memory Resist',
    accentHex: '#9d74e6',
    implemented: true
  },
  {
    id: 'headmaster',
    numeral: 'VI',
    bossName: 'The Headmaster',
    location: 'The Buried Administrative Tower',
    difficulty: '8.5 / 10',
    reward: 'Final Ability Upgrade',
    accentHex: '#e09a43',
    implemented: true
  },
  {
    id: 'the_one_waiting',
    numeral: 'VII',
    bossName: 'The One Who Was Waiting',
    location: 'The Original College / Final Nightmare',
    difficulty: '10 / 10',
    reward: 'The Truth',
    accentHex: '#e63c4b',
    implemented: true
  }
];

export const NIGHTMARE_ITEMS: Record<string, InventoryItem> = {
  sheet_1: {
    id: 'sheet_1',
    name: 'Answer Sheet I — Roll 047',
    description: 'Stained with black ink. First name barely visible in the margin: "RAGHAV...".'
  },
  sheet_2: {
    id: 'sheet_2',
    name: 'Answer Sheet II — Erased Ledger',
    description: 'Torn from the 2016 Examination Register. Full name scratched out: "RAGHAV SEN — ROLL 047".'
  },
  sheet_3: {
    id: 'sheet_3',
    name: 'Final Answer Sheet (Corrupted)',
    description: 'Still wet with freezing ink. Written over and over: "LET ME FINISH. LET ME LEAVE."'
  },
  secret_photo: {
    id: 'secret_photo',
    name: 'Secret: Faded Exam Hall Photo',
    description: 'Class of 2016 group photo. A tall boy in the back row has his face scratched out with a compass needle.'
  },
  secret_confession: {
    id: 'secret_confession',
    name: 'Secret: Invigilator’s Audio Log',
    description: 'Recorded at 03:17 AM: "The HOD ordered us to lock Hall B and burn sheet 047. He’s still sitting in the last row..."'
  },
  hostel_key_102: {
    id: 'hostel_key_102',
    name: 'Hostel Room 102 Key',
    description: 'Rusted brass room tag stamped "WING B — 102".'
  },
  hostel_records: {
    id: 'hostel_records',
    name: 'Warden’s Hidden Disciplinary Log',
    description: 'Lists midnight lock-ins in Room 104. One entry reads: "Transferred Roll 047’s roommate to Flooded Lab Wing — per HOD order."'
  },
  secret_warden_diary: {
    id: 'secret_warden_diary',
    name: 'Secret: Warden’s Confiscated Diary',
    description: '"If I lock every door at 10 PM, nobody can wander to the pond. Nobody disappears if nobody leaves their room..."'
  },
  secret_curfew_tape: {
    id: 'secret_curfew_tape',
    name: 'Secret: Room 104 Intercom Recording',
    description: 'Scratching on iron doors followed by the Warden’s calm voice on the speaker: "Lights out. Discipline keeps them safe."'
  },
  lab_notes_1: {
    id: 'lab_notes_1',
    name: 'Submerged Experiment Log I',
    description: 'Dr. Nair: "Project MNEMOSYNE — Water conducts memory resonance. Subject 047’s mind fractured after 17 minutes."'
  },
  lab_notes_2: {
    id: 'lab_notes_2',
    name: 'Circuit Schematic Note II',
    description: 'Emergency breaker override: "Align all 4 Circuit Conduits ON to energize the Drainage & Overload Machine."'
  },
  secret_lab_tape: {
    id: 'secret_lab_tape',
    name: 'Secret: Dr. Nair’s Drowned Cassette',
    description: '"The glass is cracking! The Headmaster locked the bulkhead from outside — they’re keeping my experiment running using students!"'
  },
  secret_hod_memo: {
    id: 'secret_hod_memo',
    name: 'Secret: HOD’s Red-Stamped Lab Memo',
    description: '"Continue memory extraction beneath the pond. Next candidate: Dev (First Year, Day Scholar). Stage the evening bus collapse."'
  },
  theatre_script: {
    id: 'theatre_script',
    name: 'Stage Cue Sheet — Act IV',
    description: 'Backstage lighting order circled in red greasepaint: "SPOTLIGHT 1: RED • SPOTLIGHT 2: GOLD • SPOTLIGHT 3: VIOLET."'
  },
  secret_carver_ledger: {
    id: 'secret_carver_ledger',
    name: 'Secret: Puppet Carver’s Ledger',
    description: '"Built wooden doubles of Kunal, Ishan, and Shetal so the Day Scholar won’t notice who really left the campus."'
  },
  secret_act_iv: {
    id: 'secret_act_iv',
    name: 'Secret: Torn Script — Final Act',
    description: '"STAGE DIRECTION: When Dev thinks he is free, pull the string beneath the hospital bed. Enter HOD — smile."'
  },
  genuine_mem_1: {
    id: 'genuine_mem_1',
    name: 'Genuine Memory I — Morning Commute',
    description: 'Warm laughter on the Route 14B bus with Kunal & Ishan before the first bell.'
  },
  genuine_mem_2: {
    id: 'genuine_mem_2',
    name: 'Genuine Memory II — Rain at the Gate',
    description: 'Headlights cutting through dusk rain outside the college gate — the true moment everything changed.'
  },
  genuine_mem_3: {
    id: 'genuine_mem_3',
    name: 'Genuine Memory III — Shetal’s Promise',
    description: 'Shetal handing over her physics notes in the canteen: "Don’t stay past 6:30 PM, okay?"'
  },
  secret_redacted_vol: {
    id: 'secret_redacted_vol',
    name: 'Secret: Redacted Biography — Dev',
    description: 'Whole chapters have been neatly excised with a razor. Stamped at the spine: "ALTERED BY TOWER ARCHIVE."'
  },
  secret_aria_book: {
    id: 'secret_aria_book',
    name: 'Secret: Aria’s Unwritten Book',
    description: 'Every page is blank except the last: "When they erased my name from the pond, only Dev still heard my voice."'
  },
  admin_doc_1: {
    id: 'admin_doc_1',
    name: 'Confidential File I — Photo Match #047',
    description: 'Thousands of student dossiers line these shelves — yet File #047 has DEV’s photograph stapled over the erased name Raghav Sen.'
  },
  admin_doc_2: {
    id: 'admin_doc_2',
    name: 'Confidential File II — Seven-Door Monitor',
    description: '"All seven nightmare sectors remain under Executive Tower surveillance. Project Codename: MNEMOSYNE."'
  },
  admin_doc_3: {
    id: 'admin_doc_3',
    name: 'Confidential File III — Executive Passkey',
    description: 'Security clearance slip: Subject Name DEV • Roll File 047 • Project Password MNEMOSYNE.'
  },
  secret_headmaster_tape: {
    id: 'secret_headmaster_tape',
    name: 'Secret: Headmaster’s Private Recording',
    description: '"Cycle 14: Subject Dev reached the Buried Tower again. He always forgets how many times he has stood in front of my desk..."'
  },
  secret_dev_intake: {
    id: 'secret_dev_intake',
    name: 'Secret: Dev’s Stamped Intake Photo',
    description: 'A faded black-and-white intake photo dated YEARS before Dev joined college — showing Dev staring calmly at the camera.'
  },
  pond_truth_shard: {
    id: 'pond_truth_shard',
    name: 'Shard of the Original Pond',
    description: 'Water trapped inside glass that never ripples. Reflection shows two names merged into one: DEV / RAGHAV SEN — ROLL 047.'
  },
  secret_aria_truth: {
    id: 'secret_aria_truth',
    name: 'Secret: Aria’s Confessional Note',
    description: '"I never told you the whole truth, Dev. Every time the cycle resets at the pond, I wait in the library hoping this will be the time you remember."'
  }
};

export const NIGHTMARE_OBJECTIVES: Record<string, ObjectiveData> = {
  hub_speak_aria: {
    id: 'hub_speak_aria',
    title: 'Beneath the Pond',
    hint: 'You woke up beneath the college. Speak with Aria in the hall of seven doors.'
  },
  hub_enter_door1: {
    id: 'hub_enter_door1',
    title: 'Door I — Abandoned Examination Block',
    hint: 'Enter Door I to face The Last Student and learn why the pond chose you.'
  },
  hub_door1_cleared: {
    id: 'hub_door1_cleared',
    title: 'Door II — Abandoned College Hostel',
    hint: 'Echo Sense II unlocked! Enter Door II in the Sanctum to confront The Warden.'
  },
  hub_door2_cleared: {
    id: 'hub_door2_cleared',
    title: 'Door III — Flooded Science Laboratory',
    hint: 'Sprint Stamina II unlocked! Enter Door III to face The Drowned Professor.'
  },
  hub_door3_cleared: {
    id: 'hub_door3_cleared',
    title: 'Door IV — Abandoned Theatre & Workshop',
    hint: 'Pulse Break II unlocked! Enter Door IV to confront The Puppet Master.'
  },
  hub_door4_cleared: {
    id: 'hub_door4_cleared',
    title: 'Door V — Infinite Library of Memories',
    hint: 'Mindflare Mastery unlocked! Enter Door V to face The Memory Eater.'
  },
  hub_door5_cleared: {
    id: 'hub_door5_cleared',
    title: 'Door VI — The Buried Administrative Tower',
    hint: 'Advanced Memory Resist unlocked! Enter Door VI to confront The Headmaster.'
  },
  hub_door6_cleared: {
    id: 'hub_door6_cleared',
    title: 'Door VII — The One Who Was Waiting',
    hint: 'Final Ability Upgrade (Tier III) unlocked! Enter the final Door VII in the Sanctum to face the truth.'
  },
  hub_all_cleared: {
    id: 'hub_all_cleared',
    title: 'All Seven Nightmares Conquered',
    hint: 'Every door in the Sanctum stands open. You may replay any nightmare door anytime.'
  },
  final_challenges: {
    id: 'final_challenges',
    title: 'Complete the 7 Memory Challenges',
    hint: 'Explore the combined nightmare college, talk to the shifting voices (Kunal, Ishan, Shetal, Aria), and awaken all 7 Memory Shrines from the earlier worlds!'
  },
  final_confront: {
    id: 'final_confront',
    title: 'Face The One Who Was Waiting',
    hint: 'All 7 memory challenges complete! Walk down the central corridor to the figure that looks like Dev.'
  },
  final_boss: {
    id: 'final_boss',
    title: 'Survive The One Who Was Waiting',
    hint: 'Phase I: Reflection copies you • Phase II: Echoes of past bosses • Phase III: Arena breaks apart — align the 3 Truth Seals [E] • Phase IV: The Choice!'
  },
  final_clinic: {
    id: 'final_clinic',
    title: 'College Clinic — Recovery Ward',
    hint: 'Morning sunlight pours across the clinic bed...'
  },
  admin_explore: {
    id: 'admin_explore',
    title: 'Infiltrate the Administrative Tower',
    hint: 'Avoid sweeping security cameras & faculty patrols! Collect 3 Confidential Files and shut down both Security Breakers (West & East).'
  },
  admin_password: {
    id: 'admin_password',
    title: 'Unlock the Headmaster’s Executive Office',
    hint: 'Enter the Identity & Password credentials discovered in the files at the North Executive Terminal!'
  },
  admin_boss: {
    id: 'admin_boss',
    title: 'Defeat The Headmaster',
    hint: 'Use ALL 4 abilities: [1] Echo Sense exposes him, [2] Pulse Break breaks Lockdowns & Faculty, [3] Mindflare shatters False Devs, [4] Memory Resist survives Reality Distortion! Hack Override Consoles [E]!'
  },
  admin_exit: {
    id: 'admin_exit',
    title: 'Return to the Seven Doors',
    hint: 'The Buried Tower is silent. Leave through the south executive elevator gate.'
  },
  memlib_collect: {
    id: 'memlib_collect',
    title: 'Recover 3 Genuine Memories',
    hint: 'Use [1] Echo Sense II to spot real memories (CYAN) vs fake ones (RED) and avoid the phasing Memory Eater!'
  },
  memlib_reconstruct: {
    id: 'memlib_reconstruct',
    title: 'Reconstruct Your True Memory',
    hint: 'Return to the Central Reconstruction Altar to verify your 3 genuine memories and draw out the Memory Eater!'
  },
  memlib_boss: {
    id: 'memlib_boss',
    title: 'Defeat The Memory Eater',
    hint: 'Avoid void holes & shifting shelves! Use [1] Echo Sense to expose it, [3] Mindflare on copies, & ignite True Memory Beacons [E]!'
  },
  memlib_erased: {
    id: 'memlib_erased',
    title: '??? — MEMORY ERASED',
    hint: 'Who are you? Why are you here? Cast [4] Memory Resist or [1] Echo Sense II to remember!'
  },
  memlib_exit: {
    id: 'memlib_exit',
    title: 'Return to the Seven Doors',
    hint: 'Your memories are intact. Leave through the south archive gate.'
  },
  theatre_strings: {
    id: 'theatre_strings',
    title: 'Explore Backstage & Cut 3 Puppet Strings',
    hint: 'Inspect the puppets on stage to tell real from fake, avoid Puppet Patrols, and cut all 3 crimson String Anchors backstage!'
  },
  theatre_stage_puzzle: {
    id: 'theatre_stage_puzzle',
    title: 'Solve the Stage Control Board',
    hint: 'Use the Stage Control Booth (West Balcony) to set the 3 spotlight levers and drop the main curtain!'
  },
  theatre_boss: {
    id: 'theatre_boss',
    title: 'Defeat The Puppet Master',
    hint: 'Dodge sliding stage sets & string traps! Destroy the Stage Winches [E] to expose his true body & shatter fake friends with [3] Mindflare!'
  },
  theatre_exit: {
    id: 'theatre_exit',
    title: 'Return to the Seven Doors',
    hint: 'The theatre curtains have fallen. Leave through the south lobby doors.'
  },
  lab_pumps: {
    id: 'lab_pumps',
    title: 'Drain the Flooded Laboratory',
    hint: 'Stay on dry platforms or avoid Water Lurkers. Activate Drainage Pumps A (West) & B (East)!'
  },
  lab_circuit: {
    id: 'lab_circuit',
    title: 'Restore Laboratory Power',
    hint: 'Solve the Electrical Circuit Panel on the North Control Deck to power the Experiment Machine.'
  },
  lab_boss: {
    id: 'lab_boss',
    title: 'Defeat The Drowned Professor',
    hint: 'Climb dry platforms to dodge electric water! Drain the room [E] & hit Overload Switch [E] — use [1] Echo Sense on Water Clones!'
  },
  lab_exit: {
    id: 'lab_exit',
    title: 'Return to the Seven Doors',
    hint: 'The laboratory water has drained away. Leave through the south airlock.'
  },
  hostel_explore: {
    id: 'hostel_explore',
    title: 'Explore the Abandoned Hostel',
    hint: 'Avoid the patrolling Warden (hide in wardrobes/bathrooms [E]). Find Room 102 Key in Room 101 & restore power in Room 103.'
  },
  hostel_rescue: {
    id: 'hostel_rescue',
    title: 'Rescue the Trapped Student & Restore Power',
    hint: 'Unlock Room 102 to rescue the trapped memory, and flip the Fuse Box in Room 103.'
  },
  hostel_keypad: {
    id: 'hostel_keypad',
    title: 'Disable Hostel Security Console',
    hint: 'Enter the cursed room number at the North Warden’s Office Console to expose his hidden records!'
  },
  hostel_boss: {
    id: 'hostel_boss',
    title: 'Defeat The Warden',
    hint: 'Use [1] Echo Sense II during blackouts, smash glowing Security Relays [E] or stun his charges with [2]/[3]!'
  },
  hostel_exit: {
    id: 'hostel_exit',
    title: 'Return to the Seven Doors',
    hint: 'The hostel is quiet. Leave through the south entrance doors.'
  },
  exam_explore: {
    id: 'exam_explore',
    title: 'Search the Examination Block',
    hint: 'Find Answer Sheets I & II in the West & East rooms, and learn the student’s erased identity. Hide under desks [E] when the pen stops scratching!'
  },
  exam_clock_puzzle: {
    id: 'exam_clock_puzzle',
    title: 'Solve the Master Clock Puzzle',
    hint: 'Set the Master Hall Clock in the north alcove to the frozen exam time (check the wall clocks & notes) to open the Safe.'
  },
  exam_take_final_sheet: {
    id: 'exam_take_final_sheet',
    title: 'Claim the Final Answer Sheet',
    hint: 'Take the Final Answer Sheet from the unlocked Invigilator’s Safe — prepare to face The Last Student!'
  },
  exam_boss_fight: {
    id: 'exam_boss_fight',
    title: 'Defeat The Last Student',
    hint: 'Use [1] Echo Sense to reveal Raghav Sen’s erased identity & expose his Corrupted Sheet, then strike with [2]/[3] or tear the sheet at his desk!'
  },
  exam_exit: {
    id: 'exam_exit',
    title: 'Return to the Seven Doors',
    hint: 'The Examination Block is quiet now. Leave through the south double doors.'
  }
};

export const NIGHTMARE_DIALOGUES: Record<string, DialogueSequence> = {
  pond_ritual_collapse: {
    id: 'pond_ritual_collapse',
    lines: [
      {
        speaker: 'Aria',
        role: 'By the Ritual Water',
        text: 'Step close to the reflection, Dev. Press your memory against the water...'
      },
      {
        speaker: 'Dev',
        text: 'Wait — the water isn’t opening a doorway! It’s pulling me under!'
      },
      {
        speaker: 'Aria',
        text: 'Hold your breath, Dev! The pond remembers what lies beneath this college!'
      }
    ]
  },
  hub_wakeup: {
    id: 'hub_wakeup',
    lines: [
      {
        speaker: 'Dev',
        role: 'Beneath the College',
        text: 'Cold terrazzo... cracked pillars... It looks like our college corridor, except the sky is solid stone and black water drips from the ceiling.'
      },
      {
        speaker: 'Aria',
        role: 'Sanctum of Seven Doors',
        text: 'There are seven doors. Seven forgotten stories. Seven people who never really left this place.'
      },
      {
        speaker: 'Dev',
        text: 'Why did the pond drag me down here, Aria? Why me?'
      },
      {
        speaker: 'Aria',
        role: 'Sanctum of Seven Doors',
        text: 'The answer is split across all seven rooms. Start with Door I — the Abandoned Examination Block. Listen carefully for the sound of a pen.'
      }
    ]
  },
  hub_door_locked: {
    id: 'hub_door_locked',
    lines: [
      {
        speaker: 'Sealed Nightmare Door',
        text: 'Heavy iron bolts hold this door shut. The seal only yields after the earlier nightmare is laid to rest.'
      }
    ]
  },
  hub_door_coming_soon: {
    id: 'hub_door_coming_soon',
    lines: [
      {
        speaker: 'The Final Door — Sealed',
        text: 'Familiar college bells ring faintly behind Door VII — The Original College / Final Nightmare. Tell your developer when you’re ready to build Boss 7 (The One Who Was Waiting) and the Final Ending!'
      }
    ]
  },
  exam_intro: {
    id: 'exam_intro',
    lines: [
      {
        speaker: 'Dev',
        role: 'Abandoned Examination Block',
        text: 'Every single clock on these walls has stopped at the exact same minute... 03:17.'
      },
      {
        speaker: 'Dev',
        text: 'Do you hear that? Someone inside the examination hall is writing without stopping. Scratch... scratch... scratch...'
      },
      {
        speaker: 'Aria',
        role: 'Echo in Your Ear',
        text: 'Stay quiet, Dev. He won’t look up while he’s writing — but the moment the pen stops, duck under a desk [E] or break his sightline. Find his three missing answer sheets and learn his name.'
      }
    ]
  },
  exam_found_sheet_1: {
    id: 'exam_found_sheet_1',
    lines: [
      {
        speaker: 'Answer Sheet I (Invigilator’s Office)',
        text: 'Red ink slashes across the top: "ABSENT — RECORD EXPUNGED." Underneath the smudge, a pencil margin reads: "RAGHAV... Seat 47 — Back Row."'
      },
      {
        speaker: 'Dev',
        text: 'Someone erased his exam paper on purpose. There’s a sticky note on the clock log: "Exam halted at 03:17. Safe dial synced to halt time."'
      }
    ]
  },
  exam_found_sheet_2: {
    id: 'exam_found_sheet_2',
    lines: [
      {
        speaker: 'Answer Sheet II (Archive Room)',
        text: 'Inside the half-burned 2016 Examination Register, one row was scraped clean with a blade. Holding it to the light reveals the indentation: "RAGHAV SEN — ROLL 047 — NEVER LEFT HALL B."'
      },
      {
        speaker: 'Dev',
        text: 'Raghav Sen... Nobody in our batch has ever heard that name. They erased him completely.'
      }
    ]
  },
  exam_secret_photo: {
    id: 'exam_secret_photo',
    lines: [
      {
        speaker: 'Secret Discovery — Faded Photograph',
        text: 'A 2016 batch photo pinned under the counter. The boy in the last row has his face scratched out — and on the back, someone wrote: "THE POND REMEMBERS 047. ASK THE HOD."'
      }
    ]
  },
  exam_secret_tape: {
    id: 'exam_secret_tape',
    lines: [
      {
        speaker: 'Secret Audio Log — Invigilator’s Tape',
        text: '[Static crackles] "...It’s 03:17 AM. The boy won’t stop writing even after the lights died. The Headmaster and HOD ordered us to seal the examination wing and delete Roll 047 from every register. God forgive us..."'
      }
    ]
  },
  exam_empty_desk_clue: {
    id: 'exam_empty_desk_clue',
    lines: [
      {
        speaker: 'Examination Desk',
        text: 'Every desk in this hall has a student name carved or taped to the corner — except the last desk in the back row, where the name strip was ripped away.'
      }
    ]
  },
  exam_clock_unlocked: {
    id: 'exam_clock_unlocked',
    lines: [
      {
        speaker: 'Master Hall Clock',
        text: 'The hands lock into 03:17 with a heavy metallic clunk! Beside the clock, the steel Invigilator’s Safe clicks open — revealing the Final Answer Sheet.'
      },
      {
        speaker: 'Dev',
        text: 'The scratching in the back row just got louder. The second I take that final sheet, he’s going to come after me.'
      }
    ]
  },
  exam_boss_intro: {
    id: 'exam_boss_intro',
    lines: [
      {
        speaker: 'The Last Student',
        role: 'Boss I • Roll 047',
        text: 'TIME... IS NOT UP! GIVE BACK MY SHEET! IF I FINISH, THEY HAVE TO LET ME LEAVE!'
      },
      {
        speaker: 'Aria',
        role: 'Echo Voice',
        text: 'Dev! Use [1] Echo Sense to call out his true name — RAGHAV SEN — and expose his Corrupted Answer Sheet! Then shatter it with [2] Pulse Break, [3] Mindflare, or rip the glowing sheet on the back desk [E]!'
      }
    ]
  },
  exam_boss_phase2: {
    id: 'exam_boss_phase2',
    lines: [
      {
        speaker: 'The Last Student',
        role: 'Repeating Examination Hall',
        text: 'THE BELL NEVER RINGS! START AGAIN! START THE EXAM AGAIN!'
      },
      {
        speaker: 'Aria',
        text: 'He’s trapping the room in a loop! Use [1] Echo Sense to pierce the illusion and destroy the corrupted sheet!'
      }
    ]
  },
  exam_boss_defeat: {
    id: 'exam_boss_defeat',
    lines: [
      {
        speaker: 'Raghav Sen — The Last Student',
        role: 'Roll 047',
        text: 'Raghav... Sen... Roll zero-four-seven...'
      },
      {
        speaker: 'Raghav Sen — The Last Student',
        text: 'At least someone remembered my name.'
      },
      {
        speaker: 'Upgrade Unlocked — Echo Sense II',
        text: 'A warm golden echo sinks into Dev’s chest. ECHO SENSE UPGRADED: Longer reveal (8.5s), faster cooldown (4.0s), wider sonar range, and 2× vulnerability damage!'
      },
      {
        speaker: 'Dev',
        text: 'Wait... on the back of his torn roll slip, there’s a hostel room stamp — "HOSTEL BLOCK — WARDEN’S OFFICE." I need to head back to the Seven Doors.'
      }
    ]
  },
  hostel_intro: {
    id: 'hostel_intro',
    lines: [
      {
        speaker: 'Dev',
        role: 'Abandoned College Hostel',
        text: 'A hostel wing... our college is supposed to be for day scholars. This building shouldn’t even exist.'
      },
      {
        speaker: 'Intercom Speaker',
        role: 'Crackling Static',
        text: '"ATTENTION STUDENTS. CURFEW VIOLATION DETECTED IN WING B. RETURN TO YOUR BEDS IMMEDIATELY."'
      },
      {
        speaker: 'Aria',
        role: 'Echo in Your Ear',
        text: 'The Warden patrols the main corridor. Hide in wardrobes or washrooms [E] when his red torch swings near! Search Room 101 for keys, Room 103 for the fuse box, and listen for someone trapped inside Room 102.'
      }
    ]
  },
  hostel_found_key_102: {
    id: 'hostel_found_key_102',
    lines: [
      {
        speaker: 'Dev',
        text: 'Got the brass key to Room 102! There are old photographs pinned above the broken cot — half the faces are circled in red ink.'
      }
    ]
  },
  hostel_room_102_locked: {
    id: 'hostel_room_102_locked',
    lines: [
      {
        speaker: 'Locked Door — Room 102',
        text: 'Someone is whispering softly behind the wood... It’s bolted shut. Check Room 101 across the hall for the key.'
      }
    ]
  },
  hostel_rescue_student: {
    id: 'hostel_rescue_student',
    lines: [
      {
        speaker: 'Trapped Student Memory',
        role: 'Hostel Wing B',
        text: 'Don’t let him hear you! He locked everyone who asked about Roll 047 inside the punishment cell — Room 1-0-4!'
      },
      {
        speaker: 'Trapped Student Memory',
        text: 'His security console in the north office uses that room number as the override code: 104. Restore power in Room 103 first, then shut his system down!'
      },
      {
        speaker: 'Dev',
        text: 'Code 104... You’re free now. Rest easy.'
      }
    ]
  },
  hostel_power_restored: {
    id: 'hostel_power_restored',
    lines: [
      {
        speaker: 'Hostel Breaker Box',
        text: 'Heavy switches slam upward! Buzzing fluorescent tubes flicker awake down the hallway, and the North Security Console hums to life.'
      },
      {
        speaker: 'Intercom Speaker',
        text: '"UNAUTHORIZED POWER TAMPERING DETECTED. INITIATING WING B LOCKDOWN."'
      }
    ]
  },
  hostel_console_no_power: {
    id: 'hostel_console_no_power',
    lines: [
      {
        speaker: 'Warden’s Security Console',
        text: 'The terminal screen is dead. Restore hostel electricity at the Fuse Box inside Room 103 (West-North) first.'
      }
    ]
  },
  hostel_secret_diary: {
    id: 'hostel_secret_diary',
    lines: [
      {
        speaker: 'Secret Discovery — Warden’s Diary',
        text: '"October 19: Another boy went missing near the pond. The Headmaster told me to keep the remaining students silent. If I lock every hostel door at dusk, nobody can leave. Nobody gets hurt if nobody leaves."'
      }
    ]
  },
  hostel_secret_tape: {
    id: 'hostel_secret_tape',
    lines: [
      {
        speaker: 'Secret Audio Log — Room 104 Intercom',
        text: '[Intercom buzzes] "Lights out, boys. Stop banging on Room 104. Tomorrow the Drowned Lab needs another volunteer — stay in your beds and you’ll be safe..."'
      }
    ]
  },
  hostel_boss_intro: {
    id: 'hostel_boss_intro',
    lines: [
      {
        speaker: 'The Warden',
        role: 'Boss II • Hostel Wing B',
        text: 'RULE VIOLATOR! TAMPERING WITH HOSTEL RECORDS AFTER CURFEW! LOCKING ALL DOORS!'
      },
      {
        speaker: 'Aria',
        role: 'Echo Voice',
        text: 'He’s killing the lights and calling fake intercom alerts! Use [1] Echo Sense II to see him in blackouts, smash the glowing Security Relays [E], and dodge his baton charges!'
      }
    ]
  },
  hostel_boss_phase2: {
    id: 'hostel_boss_phase2',
    lines: [
      {
        speaker: 'The Warden',
        role: 'Full Curfew Lockdown',
        text: 'NOBODY LEAVES MY HOSTEL! SIRENS ON! LIGHTS OUT!'
      }
    ]
  },
  hostel_boss_defeat: {
    id: 'hostel_boss_defeat',
    lines: [
      {
        speaker: 'Hostel Curfew Bell',
        text: '[A slow, lonely brass bell echoes softly down the corridor...]'
      },
      {
        speaker: 'The Warden',
        role: 'Hostel Wing B',
        text: 'Lights out. Everyone is home.'
      },
      {
        speaker: 'Upgrade Unlocked — Sprint Stamina II',
        text: 'SPRINT STAMINA UPGRADED: Max stamina increased (100 → 160), faster sprint speed, lower drain, and quicker recovery!'
      },
      {
        speaker: 'Dev',
        text: 'His hidden log mentions a "Flooded Science Laboratory" next... Door III in the Sanctum should be open now.'
      }
    ]
  },
  lab_intro: {
    id: 'lab_intro',
    lines: [
      {
        speaker: 'Dev',
        role: 'Flooded Science Laboratory',
        text: 'Freezing pond water covers the entire floor... cracked glass beakers and swollen notebooks are floating everywhere.'
      },
      {
        speaker: 'Dev',
        text: 'Wait — look at the giant submerged glass chamber up north! Someone is floating inside it... staring right at me!'
      },
      {
        speaker: 'Aria',
        role: 'Echo in Your Ear',
        text: 'That is Dr. Nair — The Drowned Professor. Watch for pale lurkers moving under the water! Stay on the raised steel walkways, turn on Drainage Pumps A & B, and restore the North Circuit Panel.'
      }
    ]
  },
  lab_pump_done: {
    id: 'lab_pump_done',
    lines: [
      {
        speaker: 'Drainage Pump Activated',
        text: 'Rusty impellers groan to life, churning dark water into the grates!'
      }
    ]
  },
  lab_all_pumps_done: {
    id: 'lab_all_pumps_done',
    lines: [
      {
        speaker: 'Drainage Network Online',
        text: 'Both pumps roar! The water level drops sharply — exposing the North Electrical Circuit Panel in front of the glass chamber.'
      }
    ]
  },
  lab_circuit_locked: {
    id: 'lab_circuit_locked',
    lines: [
      {
        speaker: 'Submerged Circuit Panel',
        text: 'Sparking cables dangle over the water! Activate BOTH Drainage Pump A (West Bay) and Drainage Pump B (East Bay) before touching the electrical panel.'
      }
    ]
  },
  lab_note_1: {
    id: 'lab_note_1',
    lines: [
      {
        speaker: 'Submerged Experiment Log I',
        text: 'Dr. Nair: "Project MNEMOSYNE uses the college pond’s groundwater as a neural medium. When a student’s consciousness enters the fluid, forgotten fears take physical form."'
      }
    ]
  },
  lab_note_2: {
    id: 'lab_note_2',
    lines: [
      {
        speaker: 'Circuit Schematic Note II',
        text: '"Each lab breaker toggles its neighboring conduits. Balance all 4 power relays to GREEN to route full voltage into the Experiment Overload Machine."'
      }
    ]
  },
  lab_secret_tape: {
    id: 'lab_secret_tape',
    lines: [
      {
        speaker: 'Secret Audio Log — Dr. Nair’s Cassette',
        text: '[Rushing water] "...I tried to shut Project MNEMOSYNE down after Roll 047! The Headmaster flooded the chamber with me inside — they’re turning our students into fuel for the cycle!"'
      }
    ]
  },
  lab_secret_memo: {
    id: 'lab_secret_memo',
    lines: [
      {
        speaker: 'Secret Document — HOD’s Red-Stamped Memo',
        text: '"DIRECTIVE 07: Maintain pond resonance. Next Day Scholar candidate: DEV. Schedule evening collapse outside college gate. Ensure Aria’s echo remains isolated."'
      },
      {
        speaker: 'Dev',
        text: 'My name... printed on an official lab directive?! The HOD planned all of this before I even missed the bus!'
      }
    ]
  },
  lab_boss_intro: {
    id: 'lab_boss_intro',
    lines: [
      {
        speaker: 'Glass Tank Shatters!',
        text: '[A deafening crack splits the observation cylinder as torrents of freezing dark water spill across the laboratory!]'
      },
      {
        speaker: 'The Drowned Professor',
        role: 'Boss III • Project MNEMOSYNE',
        text: 'THE CHAMBER FAILED! THE WATER REMEMBERS EVERY MIND WE SUBMERGED!'
      },
      {
        speaker: 'Aria',
        role: 'Echo Voice',
        text: 'Climb onto the raised steel platforms when he floods or electrifies the floor! Pull the Emergency Drainage Valve [E] and trigger the Overload Machine [E] to stun him!'
      }
    ]
  },
  lab_boss_phase2: {
    id: 'lab_boss_phase2',
    lines: [
      {
        speaker: 'The Drowned Professor',
        role: 'Submerged Consciousness',
        text: 'WHICH REFLECTION IS REAL, STUDENT?! DROWN WITH THE EXPERIMENT!'
      },
      {
        speaker: 'Aria',
        text: 'Water Clones! Use [1] Echo Sense II to spot the real Professor and [3] Mindflare to shatter the clones!'
      }
    ]
  },
  lab_boss_defeat: {
    id: 'lab_boss_defeat',
    lines: [
      {
        speaker: 'The Drowned Professor',
        role: 'Dr. Nair',
        text: 'The voltage... broke the tank’s hold... listen to me, Dev...'
      },
      {
        speaker: 'The Drowned Professor',
        text: 'Don’t let them experiment on you.'
      },
      {
        speaker: 'Upgrade Unlocked — Pulse Break II',
        text: 'PULSE BREAK UPGRADED: Wider shockwave radius, faster cooldown (6.0s), and +40% shockwave impact damage!'
      },
      {
        speaker: 'Dev',
        text: 'Something wooden washed up against the grate... a painted puppet hand stamped "THEATRE WORKSHOP — DOOR IV."'
      }
    ]
  },
  theatre_intro: {
    id: 'theatre_intro',
    lines: [
      {
        speaker: 'Dev',
        role: 'Abandoned Theatre & Workshop',
        text: 'Rows of wooden puppets hang from the rafters... Wait — that one standing in the spotlight looks exactly like Kunal!'
      },
      {
        speaker: 'Voice Behind the Stage',
        role: 'The Puppet Master',
        text: 'Everyone has strings. Some people just don’t see them.'
      },
      {
        speaker: 'Aria',
        role: 'Echo in Your Ear',
        text: 'Don’t trust the wooden copies! Use [1] Echo Sense II to spot the true memory on stage, slip backstage past the patrolling puppets, and cut all 3 glowing crimson String Anchors!'
      }
    ]
  },
  theatre_fake_puppet: {
    id: 'theatre_fake_puppet',
    lines: [
      {
        speaker: 'Wooden Puppet Copy',
        text: '[Its painted jaw clicks open unnaturally] "Why didn’t you save us, Dev? Pull our strings... pull our strings..."'
      },
      {
        speaker: 'Dev',
        text: 'That’s not really them — just carved wood and red wire!'
      }
    ]
  },
  theatre_real_memory: {
    id: 'theatre_real_memory',
    lines: [
      {
        speaker: 'True Memory — Kunal’s Echo',
        role: 'Real Friend',
        text: '“Dev! Don’t look at the fake ones — his stage lighting cue is RED, GOLD, VIOLET! Cut the three strings backstage and hit the West Booth!”'
      },
      {
        speaker: 'Dev',
        text: 'Got it — RED, GOLD, VIOLET. That one was the real Kunal.'
      }
    ]
  },
  theatre_string_cut: {
    id: 'theatre_string_cut',
    lines: [
      {
        speaker: 'Crimson String Snapped',
        text: 'The thick red marionette cable snaps with a violent twang! Somewhere behind the curtains, wooden rafters groan.'
      }
    ]
  },
  theatre_all_strings_cut: {
    id: 'theatre_all_strings_cut',
    lines: [
      {
        speaker: 'All 3 Puppet Strings Severed!',
        text: 'The backstage pulleys jam open! Head to the Stage Control Booth on the West side to set the lighting levers and expose the Puppet Master!'
      }
    ]
  },
  theatre_console_locked: {
    id: 'theatre_console_locked',
    lines: [
      {
        speaker: 'Stage Control Board',
        text: 'Tension cables jam the levers! Cut all 3 glowing crimson String Anchors in the Backstage Workshop behind the stage first.'
      }
    ]
  },
  theatre_secret_ledger: {
    id: 'theatre_secret_ledger',
    lines: [
      {
        speaker: 'Secret Discovery — Puppet Carver’s Ledger',
        text: '"Commissioned by the Buried Tower: craft lifelike replicas of Dev’s closest friends. Memories are easiest to bend when familiar faces read the script."'
      }
    ]
  },
  theatre_secret_script: {
    id: 'theatre_secret_script',
    lines: [
      {
        speaker: 'Secret Document — Torn Script (Final Act)',
        text: '"ACT VII: The subject wakes believing the play is over. Do not remove the crimson thread tied to his college ID. The HOD enters through the glass door."'
      }
    ]
  },
  theatre_boss_intro: {
    id: 'theatre_boss_intro',
    lines: [
      {
        speaker: 'The Puppet Master',
        role: 'Boss IV • Behind the Curtain',
        text: 'CURTAINS UP, DAY SCHOLAR! LET’S SEE HOW YOU DANCE WHEN YOUR OWN FRIENDS PULL THE WIRES!'
      },
      {
        speaker: 'Aria',
        role: 'Echo Voice',
        text: 'Watch the sliding stage flats and crimson string traps! Smash the glowing Stage Winches [E] on the stage wings to drop his true body, and shatter his fake friend clones with [3] Mindflare!'
      }
    ]
  },
  theatre_boss_phase2: {
    id: 'theatre_boss_phase2',
    lines: [
      {
        speaker: 'The Puppet Master',
        role: 'Act II — Grand Swapping',
        text: 'SWITCH PLACES! WHO IS THE PUPPET AND WHO IS THE MASTER NOW?!'
      }
    ]
  },
  theatre_boss_defeat: {
    id: 'theatre_boss_defeat',
    lines: [
      {
        speaker: 'Puppet Master Collapsed',
        text: '[The towering wooden crossbar snaps in half, crashing into splintered wood and tangled red strings...]'
      },
      {
        speaker: 'Lone Wooden Puppet',
        role: 'Still Moving...',
        text: '[A single wooden puppet slowly lifts its head on its own, staring straight into Dev’s eyes...]'
      },
      {
        speaker: 'Lone Wooden Puppet',
        text: 'You are not holding the strings either.'
      },
      {
        speaker: 'Upgrade Unlocked — Mindflare Mastery (II)',
        text: 'MINDFLARE MASTERED: Cooldown reduced (10s → 7.5s), +45% psychic damage, and instant illusion/clone disruption!'
      },
      {
        speaker: 'Dev',
        text: 'Tucked under its wooden hand is a torn library call-slip... "INFINITE LIBRARY OF MEMORIES — DOOR V."'
      }
    ]
  },
  memlib_intro: {
    id: 'memlib_intro',
    lines: [
      {
        speaker: 'Dev',
        role: 'Infinite Library of Memories',
        text: 'Bookshelves stretch all the way up into the dark... Every spine has a date from my own life. Some of these days I don’t even remember living!'
      },
      {
        speaker: 'Aria',
        role: 'Echo in Your Ear',
        text: 'The Memory Eater moves invisibly between these aisles, devouring anything you forget. Cast [1] Echo Sense II to reveal it — and to tell your 3 GENUINE memories from the fake ones!'
      }
    ]
  },
  memlib_genuine_found: {
    id: 'memlib_genuine_found',
    lines: [
      {
        speaker: 'Genuine Memory Recovered',
        text: 'Warm clarity rushes back into your chest. That moment really happened — nobody can erase it.'
      }
    ]
  },
  memlib_all_genuine_found: {
    id: 'memlib_all_genuine_found',
    lines: [
      {
        speaker: 'All 3 Genuine Memories Recovered!',
        text: 'The Central Reconstruction Altar at the heart of the library glows bright gold! Return to the center to confront the Memory Eater!'
      }
    ]
  },
  memlib_fake_memory: {
    id: 'memlib_fake_memory',
    lines: [
      {
        speaker: 'Implanted False Memory',
        text: '"You never had friends at that college. You walked into the pond alone..." — NO! That’s a lie! The false memory burns your mind and draws the creature closer!'
      }
    ]
  },
  memlib_altar_locked: {
    id: 'memlib_altar_locked',
    lines: [
      {
        speaker: 'Memory Reconstruction Altar',
        text: 'Three hollow sockets wait for genuine memories. Cast [1] Echo Sense II to locate all 3 true memories scattered among the shifting bookshelves.'
      }
    ]
  },
  memlib_secret_redacted: {
    id: 'memlib_secret_redacted',
    lines: [
      {
        speaker: 'Secret Discovery — Redacted Biography',
        text: 'Entire pages between 2016 and this semester have been surgically removed. In the margin, a neat executive hand wrote: "Subject retains partial recall of Roll 047. Increase memory scrubbing."'
      }
    ]
  },
  memlib_secret_aria: {
    id: 'memlib_secret_aria',
    lines: [
      {
        speaker: 'Secret Discovery — Aria’s Unwritten Book',
        text: 'Blank white pages rustle like cold wind. Only the final page holds ink: "If Dev remembers who I was before the pond, the Headmaster loses his hold on him."'
      }
    ]
  },
  memlib_boss_intro: {
    id: 'memlib_boss_intro',
    lines: [
      {
        speaker: 'The Memory Eater',
        role: 'Boss V • Infinite Library',
        text: 'SO MANY HALF-ERASED PAGES INSIDE YOUR SKULL, DAY SCHOLAR... LET ME FINISH WHAT THEY STARTED!'
      },
      {
        speaker: 'Aria',
        role: 'Echo Voice',
        text: 'It’s tearing holes in the floor and hiding inside fake copies of me and Shetal! Use [1] Echo Sense II to expose it, [4] Memory Resist if it erases your objective, and ignite the glowing True Memory Beacons [E]!'
      }
    ]
  },
  memlib_boss_phase2: {
    id: 'memlib_boss_phase2',
    lines: [
      {
        speaker: 'The Memory Eater',
        role: 'Total Amnesia',
        text: 'FORGET YOUR FRIENDS! FORGET THE ROOM! THE SHELVES ARE CLOSING IN!'
      }
    ]
  },
  memlib_boss_defeat: {
    id: 'memlib_boss_defeat',
    lines: [
      {
        speaker: 'The Memory Eater',
        role: 'Dissolving Pages',
        text: 'Wait... why were your memories already cut open before I ever touched them...?'
      },
      {
        speaker: 'The Memory Eater',
        text: 'Someone in the Buried Tower has been deliberately rewriting your life, Dev... not me...'
      },
      {
        speaker: 'Upgrade Unlocked — Advanced Memory Resist (II)',
        text: 'MEMORY RESIST UPGRADED: 9s shield duration, 10.5s cooldown, +26 HP heal, instant amnesia cleanse, and 60% damage reduction!'
      },
      {
        speaker: 'Dev',
        text: 'An executive keycard drops from the ashes — "THE BURIED ADMINISTRATIVE TOWER — DOOR VI." The Headmaster is waiting.'
      }
    ]
  },
  admin_intro: {
    id: 'admin_intro',
    lines: [
      {
        speaker: 'Dev',
        role: 'The Buried Administrative Tower',
        text: 'Thousands of metal filing cabinets stretch across an underground executive wing... Every folder has a student photograph clipped to it.'
      },
      {
        speaker: 'Dev',
        text: 'Wait — why do half of these old photographs have MY face on them?! And there’s someone sitting calmly inside the glass office at the north end...'
      },
      {
        speaker: 'The Headmaster',
        role: 'Over the Tower Intercom',
        text: 'Welcome back, Dev. Punctual as always — though you never remember your earlier visits. Please mind the surveillance cameras.'
      },
      {
        speaker: 'Aria',
        role: 'Echo in Your Ear',
        text: 'He controls all seven worlds from here! Stay out of the red camera cones, avoid the patrolling Faculty, collect 3 Confidential Files, and shut down BOTH Security Breakers (West & East)!'
      }
    ]
  },
  admin_doc_1: {
    id: 'admin_doc_1',
    lines: [
      {
        speaker: 'Confidential File I — Photo Match #047',
        text: 'Student File #047 — The photograph is unmistakably DEV, stapled directly over a scratched-out exam sheet reading "RAGHAV SEN — ROLL 047".'
      },
      {
        speaker: 'Dev',
        text: 'My face on Roll 047’s file?! That’s why the Last Student looked at me like he knew me...'
      }
    ]
  },
  admin_doc_2: {
    id: 'admin_doc_2',
    lines: [
      {
        speaker: 'Confidential File II — Seven-Door Monitor',
        text: '"DIRECTIVE VI: Surveillance feeds active across Exam Block, Hostel, Lab, Theatre, and Library. Project Password: MNEMOSYNE. Prevent subject from recalling Cycle 0."'
      }
    ]
  },
  admin_doc_3: {
    id: 'admin_doc_3',
    lines: [
      {
        speaker: 'Confidential File III — Executive Passkey',
        text: '"EXECUTIVE TERMINAL OVERRIDE — Subject Name: DEV | File Number: 047 | Project Password: MNEMOSYNE. Do not allow unauthorized access to Office Desk."'
      }
    ]
  },
  admin_breaker_off: {
    id: 'admin_breaker_off',
    lines: [
      {
        speaker: 'Security Breaker Disabled',
        text: 'Sparks pop inside the server rack — half the corridor surveillance cameras power down!'
      }
    ]
  },
  admin_all_ready: {
    id: 'admin_all_ready',
    lines: [
      {
        speaker: 'Surveillance Network Severed!',
        text: 'Both Security Breakers are offline and all 3 Confidential Files are in your hands! Approach the North Executive Terminal to unlock the Headmaster’s Office!'
      }
    ]
  },
  admin_terminal_locked: {
    id: 'admin_terminal_locked',
    lines: [
      {
        speaker: 'Executive Security Terminal',
        text: 'LOCKED — Collect all 3 Confidential Files AND shut down both Security Breakers (West & East Server Racks) before overriding the Headmaster’s office.'
      }
    ]
  },
  admin_secret_tape: {
    id: 'admin_secret_tape',
    lines: [
      {
        speaker: 'Secret Recording — Headmaster’s Private Log',
        text: '[Soft clicking pen] "Cycle 14. Dev insists this is his first time in the Buried Tower. Each time he breaks through the six doors, he walks straight back to Door VII — where he has always been waiting for himself."'
      }
    ]
  },
  admin_secret_intake: {
    id: 'admin_secret_intake',
    lines: [
      {
        speaker: 'Secret Discovery — Stamped Intake Photo (#047)',
        text: 'Dated years before your first semester — your own face stares out from a faded black-and-white intake card. On the back in red ink: "DAY SCHOLAR — ATTENDANCE NEVER CLEARED."'
      }
    ]
  },
  admin_boss_intro: {
    id: 'admin_boss_intro',
    lines: [
      {
        speaker: 'The Headmaster',
        role: 'Boss VI • The Buried Administrative Tower',
        text: 'So you finally read your own file, Dev. You have visited this office before — more times than you could bear to remember.'
      },
      {
        speaker: 'The Headmaster',
        text: 'SECURITY LOCKDOWN ENGAGED! Let the tower itself remind you where every Day Scholar belongs!'
      },
      {
        speaker: 'Aria',
        role: 'Echo Voice',
        text: 'He’s turning the whole building into a weapon! Use ALL FOUR abilities: [1] Echo Sense to break his cloak, [2] Pulse Break to shatter Faculty & Lockdown walls, [3] Mindflare on False Devs, [4] Memory Resist during Reality Distortion — and hack the glowing Override Consoles [E]!'
      }
    ]
  },
  admin_boss_phase2: {
    id: 'admin_boss_phase2',
    lines: [
      {
        speaker: 'The Headmaster',
        role: 'Phase II — Total Lockdown',
        text: 'CONTAINMENT BARRIERS UP! MEET THE VERSIONS OF YOURSELF THAT NEVER ESCAPED!'
      },
      {
        speaker: 'Aria',
        text: 'False copies of YOU, Dev! Cast [3] Mindflare II to shatter the clones and [4] Memory Resist II when reality warps!'
      }
    ]
  },
  admin_boss_phase3: {
    id: 'admin_boss_phase3',
    lines: [
      {
        speaker: 'The Headmaster',
        role: 'Phase III — Memory Overwrite',
        text: 'ENOUGH! I WILL WIPE CYCLE 14 CLEAN RIGHT HERE! OVERRIDE CAMERAS — MAXIMUM DISTORTION!'
      }
    ]
  },
  admin_boss_defeat: {
    id: 'admin_boss_defeat',
    lines: [
      {
        speaker: 'The Headmaster',
        role: 'Collapsing Executive Desk',
        text: '[Monitors spark and shatter around the marble office as the Headmaster lowers his spectacles, smiling faintly...]'
      },
      {
        speaker: 'The Headmaster',
        text: 'You think you are discovering the truth. You are only remembering it.'
      },
      {
        speaker: 'FINAL ABILITY UPGRADE — RESONANCE ASCENSION (TIER III)',
        text: 'ALL FOUR ABILITIES ASCENDED TO TIER III: Echo Sense III (3s CD / 10.5s), Pulse Break III (4.6s CD / +65% dmg), Mindflare III (5.8s CD / +75% dmg), Memory Resist III (8.5s CD / 11s / +34 HP heal)!'
      },
      {
        speaker: 'Dev',
        text: 'Only one door is left in the Sanctum... Door VII. Whatever is waiting behind it knows my name.'
      }
    ]
  },
  final_intro: {
    id: 'final_intro',
    lines: [
      {
        speaker: 'Dev',
        role: 'The Original College — Final Nightmare',
        text: 'It’s our college courtyard... except the Examination Hall, Hostel Wing B, the Flooded Lab, the Theatre stage, the Infinite Library, and the Buried Tower are all fused into the walls!'
      },
      {
        speaker: 'Distant Voices',
        text: '“Dev! We’re over here!” — Kunal’s laugh echoes from the left... Shetal calls from the flooded archway... Ishan’s voice drifts down from the hanging curtains... yet nobody is where they belong!'
      },
      {
        speaker: 'Dev',
        text: 'And look at the far north end of the central corridor... someone is standing there wearing MY hoodie, MY backpack... staring straight back at me.'
      },
      {
        speaker: 'Aria',
        role: 'Standing Near the Pond Mirror',
        text: 'Wait before you approach him, Dev. Awaken all 7 Memory Challenges fused into this college first — only then will you understand what the pond really is.'
      }
    ]
  },
  final_kunal_shift: {
    id: 'final_kunal_shift',
    lines: [
      {
        speaker: 'Kunal (Shifting Memory)',
        text: '“Bro, you almost missed Route 14B again—” [His voice distorts, his eyes turning hollow black] “—Wait. How many times have we ridden this bus, Dev? Why does your ID say Roll 047?”'
      }
    ]
  },
  final_ishan_shift: {
    id: 'final_ishan_shift',
    lines: [
      {
        speaker: 'Ishan (Shifting Memory)',
        text: '“Chill out man, the canteen samosas are still warm—” [Static ripples across his face] “—No... the clinic lights are still on. You never left the ward, Dev.”'
      }
    ]
  },
  final_shetal_shift: {
    id: 'final_shetal_shift',
    lines: [
      {
        speaker: 'Shetal (Shifting Memory)',
        text: '“You promised you wouldn’t stay past 6:30 PM...” [Her outline flickers into rain-soaked glass] “Why do you keep walking back to the pond when you already know what waits beneath it?”'
      }
    ]
  },
  final_aria_shift: {
    id: 'final_aria_shift',
    lines: [
      {
        speaker: 'Aria',
        role: 'Revealing the Truth',
        text: 'I haven’t been completely honest with you, Dev. I’m not just another student who got lost here.'
      },
      {
        speaker: 'Aria',
        text: 'Every single one of the six bosses you fought was a piece of the night everything broke — the erased exam paper, the locked hostel room, the pond experiment, the strings, the missing memories, the Headmaster’s records.'
      },
      {
        speaker: 'Aria',
        text: 'Finish the 7 Memory Challenges and walk to the end of the corridor. He’s been waiting for you since the first cycle.'
      }
    ]
  },
  final_shrine_cleared: {
    id: 'final_shrine_cleared',
    lines: [
      {
        speaker: 'Memory Challenge Awakened',
        text: 'A fracture of the hidden incident locks into place! Cold light flows down the central corridor toward the figure that looks like Dev.'
      }
    ]
  },
  final_all_shrines: {
    id: 'final_all_shrines',
    lines: [
      {
        speaker: 'All 7 Memory Challenges Complete!',
        text: 'The central pond mirror cracks wide open! The figure at the north end of the corridor slowly raises his head.'
      },
      {
        speaker: 'The One Who Was Waiting',
        role: 'At the End of the Corridor',
        text: 'Step forward, Dev. Let’s stop pretending the Pond Ritual was an escape.'
      }
    ]
  },
  final_confront_locked: {
    id: 'final_confront_locked',
    lines: [
      {
        speaker: 'The One Who Was Waiting',
        text: 'Not yet. You haven’t remembered all seven fragments of what happened here. Complete all 7 Memory Challenges around the combined college first.'
      }
    ]
  },
  final_boss_intro: {
    id: 'final_boss_intro',
    lines: [
      {
        speaker: 'The One Who Was Waiting',
        role: 'Boss VII • The Reflection',
        text: 'Look closely at my face, Dev. Every fear you ran from in those six doors — the erased exam name, the curfew, the water, the puppet strings, the stolen memories, the file with your photo — they all led back to ME.'
      },
      {
        speaker: 'The One Who Was Waiting',
        text: 'The Pond Ritual was never an escape. It was the beginning of the cycle. And you’ve repeated this nightmare fourteen times!'
      },
      {
        speaker: 'Aria',
        role: 'Echo Voice',
        text: 'PHASE I — THE REFLECTION! He copies your movement and fires your own abilities back at you! Use your Tier III powers and don’t stand still!'
      }
    ]
  },
  final_boss_phase2: {
    id: 'final_boss_phase2',
    lines: [
      {
        speaker: 'The One Who Was Waiting',
        role: 'Phase II — The Forgotten',
        text: 'YOU THINK YOU LAID THEM TO REST?! CALL BACK EVERY NIGHTMARE THAT STILL LIVES IN THIS COLLEGE!'
      },
      {
        speaker: 'Aria',
        text: 'Echoes of the earlier bosses are pouring into the corridor! Shatter them with [2] Pulse Break III and [3] Mindflare III!'
      }
    ]
  },
  final_boss_phase3: {
    id: 'final_boss_phase3',
    lines: [
      {
        speaker: 'The One Who Was Waiting',
        role: 'Phase III — The Truth',
        text: 'THE FLOOR IS FALLING AWAY! EVEN THIS COLLEGE WAS ONLY A MEMORY HOLDING YOU STILL!'
      },
      {
        speaker: 'Aria',
        text: 'The arena is breaking apart — stay off the falling void pits! Survive his storm and align all 3 glowing TRUTH SEALS [E] to trigger the Final Memory Truth!'
      }
    ]
  },
  final_boss_phase4_choice: {
    id: 'final_boss_phase4_choice',
    lines: [
      {
        speaker: 'The One Who Was Waiting',
        role: 'Phase IV — The Choice',
        text: '[He drops to one knee as shattered mirrors float motionless in the dark sky...]'
      },
      {
        speaker: 'The One Who Was Waiting',
        text: 'Every single seal is broken. Now answer me, Day Scholar — what do you choose at the end of the cycle?'
      }
    ]
  },
  final_choice_truth: {
    id: 'final_choice_truth',
    lines: [
      {
        speaker: 'Dev',
        text: 'I’m done running from the name on that exam desk. Whether the pond took me or broke me — I remember EVERY SINGLE PIECE of it. Wake me up!'
      },
      {
        speaker: 'Aria',
        role: 'Fading into Warm Morning Light',
        text: 'You finally remembered, Dev... Goodbye... and whatever happens when you open your eyes, look closely at the door.'
      }
    ]
  },
  final_choice_aria: {
    id: 'final_choice_aria',
    lines: [
      {
        speaker: 'Dev',
        text: 'I won’t let them erase Kunal, Ishan, Shetal, or YOU, Aria! Take my hand — we’re stepping out of the pond together!'
      },
      {
        speaker: 'Aria',
        role: 'Warm Light Flooding the Void',
        text: 'Thank you for never forgetting me, Dev... Open your eyes now. Just... watch the hallway outside.'
      }
    ]
  },
  final_clinic_wakeup: {
    id: 'final_clinic_wakeup',
    lines: [
      {
        speaker: 'College Clinic — Morning',
        text: '[Warm sunlight streams through pale curtains. The gentle, steady beep of a heart monitor fills the quiet room...]'
      },
      {
        speaker: 'Kunal',
        role: 'Beside Your Bed',
        text: 'Dev! Bro, you’re finally awake! You scared the life out of us — we found you unconscious by the campus path!'
      },
      {
        speaker: 'Ishan',
        role: 'Relieved',
        text: 'Easy, man, don’t try to sit up too fast. You’ve been out since yesterday evening. Everything’s totally fine now.'
      },
      {
        speaker: 'Clinic Doctor',
        role: 'Checking Your Chart',
        text: 'Vitals are steady and clear. Exhaustion and mild fever — you’re recovering nicely, Dev. Rest a few minutes and you can head home with your friends.'
      }
    ]
  },
  final_clinic_id_twist: {
    id: 'final_clinic_id_twist',
    lines: [
      {
        speaker: 'Dev',
        role: 'Looking at the Bedside Table',
        text: 'Wait... why is my college lanyard sitting next to the water glass? Let me check my ID...'
      },
      {
        speaker: 'College ID Card — Close Up',
        text: 'Your photograph stares back from the laminated plastic — but printed directly beneath your face is the exact missing name from the Examination Hall: "RAGHAV SEN — ROLL NO. 047".'
      },
      {
        speaker: 'Dev',
        text: 'No... no, that’s the name that was erased from the last row... why is it on MY college ID?!'
      }
    ]
  },
  final_clinic_hod_smile: {
    id: 'final_clinic_hod_smile',
    lines: [
      {
        speaker: 'Clinic Corridor',
        text: '[Your pulse monitor quickens. Slowly, your eyes are drawn past Kunal and Ishan toward the frosted glass door at the foot of the bed...]'
      },
      {
        speaker: 'The HOD',
        role: 'Standing Outside the Glass Door',
        text: '[Through the glass, the Head of Department stands completely still in the corridor. He looks straight at Dev... and slowly smiles.]'
      }
    ]
  }
};
