import type { DialogueSequence, InventoryItem, ObjectiveData } from '../types';

/**
 * CAMPUS BUILDING CHRONICLES — Every PIT COLLEGE building hides a unique puzzle,
 * playable 3D guardian mini-boss, and lore thread directly tied to the Roll 047 /
 * Raghav Sen / Pond Ritual / HOD main storyline.
 */

export const CAMPUS_BUILDING_ITEMS: Record<string, InventoryItem> = {
  lab_resonance_vial: {
    id: 'lab_resonance_vial',
    name: 'Pond Resonance Vial (47.0 Hz)',
    description:
      'Sealed glass ampoule from Science Lab B-12. Contains luminescent College Pond water that hums whenever Dev holds his College ID near it. (+15 Max Health)'
  },
  hostel_raghav_diary: {
    id: 'hostel_raghav_diary',
    name: "Raghav's Hostel Diary (Room 204)",
    description:
      'Torn hostel notebook recovered from Wing A Room 204. Last entry at 6:30 PM: "They are wiping my hostel record and re-issuing me as a Day Scholar tomorrow." (+20 Max Stamina)'
  },
  admin_roll047_file: {
    id: 'admin_roll047_file',
    name: 'Redacted Roll 047 Dossier',
    description:
      'Confiscated Registrar folder stamped "ATTENDANCE MARKED — CYCLE #04". Dev’s photograph is stapled directly over Raghav Sen’s erased student file. (-30% Stress Gain)'
  },
  library_aria_ribbon: {
    id: 'library_aria_ribbon',
    name: "Aria's Velvet Bookmark",
    description:
      'Recovered from the Central Library rotunda. Embroidered with: "If you forget me again, meet me by the Pond after 6:30 PM." (Faster Ability Cooldowns)'
  },
  court_kunal_band: {
    id: 'court_kunal_band',
    name: 'Chalk-Stained Wristband',
    description:
      'Found beneath the Basketball Court bleachers beside a scratched warning: "CHECK YOUR ID PHOTO — R.S."'
  },
  parking_wb047_tag: {
    id: 'parking_wb047_tag',
    name: 'Rusted Scooter Tag (WB-047)',
    description:
      'Key tag from an abandoned blue scooter chained in the parking shed for three years. Inside the helmet lay a wet lotus from the College Pond.'
  }
};

export const CAMPUS_BUILDING_OBJECTIVES: Record<string, ObjectiveData> = {
  bldg_lab_explore: {
    id: 'bldg_lab_explore',
    title: 'Science & Lab Block — The Resonance Test',
    hint: 'Read the 2 Lab Logs to discover the Pond frequency, then calibrate the Oscilloscope Vault.'
  },
  bldg_lab_boss: {
    id: 'bldg_lab_boss',
    title: 'Defeat Echo-047 (The Lab Specimen)',
    hint: 'Flip the 2 glowing Lab Grounding Switches [E] to shock-break its barrier (or use abilities [1]–[4])!'
  },
  bldg_hostel_explore: {
    id: 'bldg_hostel_explore',
    title: 'Hostel Block — Room 204 Mystery',
    hint: 'Search the 3 Hostel Clues along the corridor to learn the curfew code, then unlock Room 204’s Safe.'
  },
  bldg_hostel_boss: {
    id: 'bldg_hostel_boss',
    title: 'Banish The Curfew Shadow',
    hint: 'Hide in wardrobes [E] when chased and throw all 3 Hallway Light Breakers to burn away the Warden’s shadow!'
  },
  bldg_admin_explore: {
    id: 'bldg_admin_explore',
    title: 'Exam & Admin Block — Sealed Attendance Vault',
    hint: 'Inspect the 3 Attendance Ledgers across the desks to decode the HOD’s Vault Cipher.'
  },
  bldg_admin_boss: {
    id: 'bldg_admin_boss',
    title: 'Defeat The Archive Auditor',
    hint: 'Shatter the 3 glowing Crimson Attendance Ledgers [E] around the hall to expose and defeat the Auditor!'
  },
  bldg_library_explore: {
    id: 'bldg_library_explore',
    title: 'Central Library — Aria’s Echoes',
    hint: 'Read the 3 Golden Folios in the reading hall, then align PIT College’s true timeline on the Central Pedestal.'
  },
  bldg_library_boss: {
    id: 'bldg_library_boss',
    title: 'Banish The Silent Librarian',
    hint: 'Crouch [C] to stay quiet — running draws it fast! Ignite all 3 Brass Reading Lamps [E] to banish it.'
  }
};

export const CAMPUS_BUILDING_DIALOGUES: Record<string, DialogueSequence> = {
  // === 1. SCIENCE & LAB BLOCK ===
  lab_intro: {
    id: 'lab_intro',
    lines: [
      {
        speaker: 'Dev',
        role: 'Science & Lab Block • B-12',
        text: 'The corridor smelled like chalk outside... down here it smells like ozone and stagnant pond water.'
      },
      {
        speaker: 'Dev',
        text: 'Dr. Menon’s name is scratched off the glass containment cylinder. Check the lab logs on the benches — someone locked the HOD’s Specimen Vault behind an oscilloscope frequency.'
      }
    ]
  },
  lab_log_1: {
    id: 'lab_log_1',
    lines: [
      {
        speaker: 'Dr. Menon’s Lab Log #1',
        role: 'Consciousness Extraction Trial',
        text: '"Water samples drawn from the PIT College Pond hold residual neural signals. Subjects exposed after 6:30 PM lose episodic memory within twelve minutes."'
      },
      {
        speaker: 'Dev',
        text: 'There’s a penciled note in the margin: "First two digits of the tuning lock match the erased student’s Roll Number — 4 and 7."'
      }
    ]
  },
  lab_log_2: {
    id: 'lab_log_2',
    lines: [
      {
        speaker: 'HOD Clearance Memo',
        role: 'Confidential • Lab B-12',
        text: '"Dr. Menon — halt external publishing immediately. Tune the containment oscillator to 47.0 Hz (4 - 7 - 0) so Subject 047’s echoes remain bound inside the water."'
      },
      {
        speaker: 'Dev',
        text: '4-7-0 Hz... Why does my head ache every time I read the number 047?'
      }
    ]
  },
  lab_puzzle_solved: {
    id: 'lab_puzzle_solved',
    lines: [
      {
        speaker: 'Containment System',
        role: 'OSCILLATOR LOCKED — 47.0 Hz',
        text: 'WARNING: Containment seal ruptured! Electromagnetic Echo-047 escaping tank!'
      },
      {
        speaker: 'Echo-047',
        role: 'The Lab Specimen',
        text: 'YOU STOLE MY FREQUENCY... YOU WALK AROUND WITH MY FACE!!'
      },
      {
        speaker: 'Dev',
        text: 'Its barrier is crackling with lab current! Those two Grounding Switches on the opposite walls can overload and shatter it!'
      }
    ]
  },
  lab_boss_defeated: {
    id: 'lab_boss_defeated',
    lines: [
      {
        speaker: 'Echo-047',
        role: 'Fading Frequency',
        text: 'Dr. Menon tried to stop the HOD... the Pond is not water, Dev... it is a memory tank...'
      },
      {
        speaker: 'Dev',
        text: 'It left behind a sealed Resonance Vial glowing with the same blue shimmer as the College Pond. My pulse feels steadier already.'
      }
    ]
  },

  // === 2. STUDENT HOSTEL BLOCK ===
  hostel_intro: {
    id: 'hostel_intro',
    lines: [
      {
        speaker: 'Dev',
        role: 'Student Hostel Block • Wing A',
        text: 'Wait... I’m a day scholar, so I’ve never stepped inside Wing A. Why do I already know which floorboards creak?'
      },
      {
        speaker: 'Dev',
        text: 'Room 204’s iron lockbox is still chained to the end wall. Let’s check the old hostel notices and bunk beds for the 3-digit curfew combination.'
      }
    ]
  },
  hostel_clue_1: {
    id: 'hostel_clue_1',
    lines: [
      {
        speaker: 'Warden’s Curfew Notice',
        role: 'Pinned to Wing A Pillar',
        text: '"FIRST DIGIT OF LOCKBOX: The hour the Day Scholar gates slam shut and the iron bell rings — SIX (6)."'
      },
      {
        speaker: 'Dev',
        text: 'Six o’clock... everyone talks about 6:30 PM like a joke during class, but whoever wrote this was terrified.'
      }
    ]
  },
  hostel_clue_2: {
    id: 'hostel_clue_2',
    lines: [
      {
        speaker: 'Torn Bedframe Carvings',
        role: 'Bunk #204-B',
        text: 'Scratched deep into the steel rail: "SECOND DIGIT: THREE (3). The Warden took my roommate Raghav to the HOD’s office three nights before exams."'
      },
      {
        speaker: 'Dev',
        text: 'Raghav... His bunk pillow still has the outline of an engineering physics book pressed into the dust.'
      }
    ]
  },
  hostel_clue_3: {
    id: 'hostel_clue_3',
    lines: [
      {
        speaker: 'Static Hostel Radio',
        role: 'Looping Curfew Broadcast',
        text: '"...Final digit ZERO (0)... 6-3-0... Lights out at 6:30 PM... No boarder may speak the name Raghav Sen..."'
      },
      {
        speaker: 'Dev',
        text: '6-3-0. That’s the lockbox code at the end of the corridor.'
      }
    ]
  },
  hostel_puzzle_solved: {
    id: 'hostel_puzzle_solved',
    lines: [
      {
        speaker: 'Hostel Intercom',
        role: 'CURFEW BREACH DETECTED',
        text: '"PAST CURFEW! BOARDER OUT OF BED! LIGHTS OUT!!"'
      },
      {
        speaker: 'The Curfew Shadow',
        role: 'Warden’s Echo',
        text: 'NO ONE LEAVES WING A AFTER 6:30!!'
      },
      {
        speaker: 'Dev',
        text: 'The lights died! I can hide inside the steel wardrobes if it gets too close — and throw all 3 Hallway Light Breakers to flood the corridor and banish it!'
      }
    ]
  },
  hostel_boss_defeated: {
    id: 'hostel_boss_defeated',
    lines: [
      {
        speaker: 'The Curfew Shadow',
        role: 'Dissolving in Fluorescent Light',
        text: '"Room 204... empty... the HOD said he was always a Day Scholar..."'
      },
      {
        speaker: 'Dev',
        text: 'Inside the lockbox is Raghav’s Hostel Diary. The last page reads: "They are erasing my hostel bed and putting me on the 14B morning bus tomorrow." Wait... I ride the 14B bus!'
      }
    ]
  },

  // === 3. EXAM & ADMIN BLOCK ===
  admin_intro: {
    id: 'admin_intro',
    lines: [
      {
        speaker: 'Dev',
        role: 'Exam & Admin Block • Registrar Hall',
        text: 'Row after row of silent examination benches, and behind the counter sits the HOD’s crimson Archive Vault.'
      },
      {
        speaker: 'Dev',
        text: 'Three attendance ledgers are still left open across the desks. Reading them should reveal the 3-part cipher to open the vault.'
      }
    ]
  },
  admin_ledger_1: {
    id: 'admin_ledger_1',
    lines: [
      {
        speaker: 'Ledger I — Enrollment Roll',
        role: 'Registrar Stamp',
        text: '"Roll 046: Present. Roll 047: [NAME OVERWRITTEN IN RED INK — REASSIGNED AS DAY SCHOLAR]. Roll 048: Present."'
      },
      {
        speaker: 'Dev',
        text: 'Cipher Part 1: ROLL 047. Someone literally scratched out the original student’s name with a razor blade.'
      }
    ]
  },
  admin_ledger_2: {
    id: 'admin_ledger_2',
    lines: [
      {
        speaker: 'Ledger II — Gate Exit Log',
        role: 'Signed by HOD',
        text: '"All Day Scholars exited before 6:30 PM — EXCEPT Subject 047. Cycle reset scheduled at dusk."'
      },
      {
        speaker: 'Dev',
        text: 'Cipher Part 2: 6:30 PM. Every building in this college points back to the exact same minute.'
      }
    ]
  },
  admin_ledger_3: {
    id: 'admin_ledger_3',
    lines: [
      {
        speaker: 'Ledger III — HOD Directive',
        role: 'Sealed Wax Stamp',
        text: '"Final authentication phrase for the Sealed Attendance Vault: ATTENDANCE MARKED. Ensure Kunal, Ishan, and Shetal notice nothing unusual."'
      },
      {
        speaker: 'Dev',
        text: 'My friends’ names are written right here in the HOD’s register?! I need to crack that vault now!'
      }
    ]
  },
  admin_puzzle_solved: {
    id: 'admin_puzzle_solved',
    lines: [
      {
        speaker: 'Vault Alarm',
        role: 'UNAUTHORIZED ACCESS — SUBJECT 047',
        text: 'LOCKDOWN INITIATED! ARCHIVE AUDITOR DEPLOYED!'
      },
      {
        speaker: 'The Archive Auditor',
        role: 'Keeper of Erased Names',
        text: 'YOUR ATTENDANCE WAS ALREADY MARKED, ROLL 047! RETURN TO YOUR SEAT!'
      },
      {
        speaker: 'Dev',
        text: 'Its red ink shield is linked to the 3 glowing Cursed Attendance Ledgers on the exam desks! I have to shatter all three!'
      }
    ]
  },
  admin_boss_defeated: {
    id: 'admin_boss_defeated',
    lines: [
      {
        speaker: 'The Archive Auditor',
        role: 'Crumbling into Red Ash',
        text: '"Even if you burn the ledger... the HOD keeps the master copy in the clinic..."'
      },
      {
        speaker: 'Dev',
        text: 'I grabbed the Redacted Roll-047 Dossier from the safe. My own photo is clipped over a boy named Raghav Sen — stamped "CYCLE #04 — ACTIVE".'
      }
    ]
  },

  // === 4. CENTRAL LIBRARY & READING HALL ===
  library_intro: {
    id: 'library_intro',
    lines: [
      {
        speaker: 'Dev',
        role: 'Central Library • Grand Reading Hall',
        text: 'This is the main East Library — miles bigger than the restricted wing, yet there isn’t a single librarian at the desk.'
      },
      {
        speaker: 'Whispering Voice (Aria)',
        role: 'Echo Through the Stacks',
        text: '"Dev... I hid three golden folios between the reading tables before they wiped my shelf. Put our history back in order at the center pedestal..."'
      }
    ]
  },
  library_folio_1: {
    id: 'library_folio_1',
    lines: [
      {
        speaker: 'Golden Folio I',
        role: 'Year 1 — The Beginning',
        text: '"FIRST EVENT: Dr. Menon and the HOD began the Pond Experiment beneath PIT College, testing whether human memories could be preserved in water."'
      }
    ]
  },
  library_folio_2: {
    id: 'library_folio_2',
    lines: [
      {
        speaker: 'Golden Folio II',
        role: 'Year 2 — The Accident',
        text: '"SECOND EVENT: At 6:30 PM during finals week, Roll 047 discovered the truth and vanished near the Pond steps — the 6:30 PM Disappearance."'
      }
    ]
  },
  library_folio_3: {
    id: 'library_folio_3',
    lines: [
      {
        speaker: 'Golden Folio III',
        role: 'Year 3 — Present Day',
        text: '"THIRD EVENT: To hide the scandal, the HOD triggered the Memory Wipe — turning Roll 047 into a Day Scholar who repeats the same college day forever."'
      },
      {
        speaker: 'Dev',
        text: '1. The Pond Experiment → 2. The 6:30 PM Disappearance → 3. The Memory Wipe. I’m ready for the Central Pedestal.'
      }
    ]
  },
  library_puzzle_solved: {
    id: 'library_puzzle_solved',
    lines: [
      {
        speaker: 'The Silent Librarian',
        role: 'Guardian of Forbidden Memory',
        text: 'SHHHHHH... FORBIDDEN PAGES MUST NEVER BE READ ALOUD...'
      },
      {
        speaker: 'Dev',
        text: 'Every footstep echoes! If I crouch [C] I can slip past it silently — and light the 3 Brass Reading Lamps around the rotunda to burn away its shadow!'
      }
    ]
  },
  library_boss_defeated: {
    id: 'library_boss_defeated',
    lines: [
      {
        speaker: 'Aria (Memory Echo)',
        role: 'Central Rotunda',
        text: '"Thank you, Dev. Take my velvet bookmark. Now even if the HOD resets the clock, part of you will always remember who waited for you at the Pond."'
      },
      {
        speaker: 'Dev',
        text: 'Aria’s bookmark feels strangely warm. My mind feels sharper — my abilities will recharge noticeably faster now.'
      }
    ]
  },

  // === 5. OUTDOOR LANDMARK SECRETS ===
  court_secret: {
    id: 'court_secret',
    lines: [
      {
        speaker: 'Scratched Bleacher Message',
        role: 'Back Quadrangle Basketball Court',
        text: 'Carved under the concrete bleachers beside a faded wristband: "DEV — IF YOU ARE READING THIS, CHECK YOUR COLLEGE ID PHOTO. DON’T TRUST THE 6:30 BELL. — R.S."'
      },
      {
        speaker: 'Dev',
        text: 'Wait — that’s Kunal’s old blue wristband from last semester... and the handwriting underneath looks eerily like my own.'
      }
    ]
  },
  parking_secret: {
    id: 'parking_secret',
    lines: [
      {
        speaker: 'Abandoned Blue Scooter',
        role: 'Student Parking Shed • Bay 8',
        text: 'Thick dust blankets an old scooter chained to the iron pillar. The rusted plate reads "WB-047". Inside the hanging helmet rests a freshly wet lotus flower from the College Pond.'
      },
      {
        speaker: 'Dev',
        text: 'Nobody has moved this bike in three years... Wait — why does the spare key in my backpack pocket look like it fits this ignition?!'
      }
    ]
  },

  // === 6. ALL 4 BUILDINGS COMPLETED — GRAND CAMPUS REVELATION ===
  all_four_buildings_complete: {
    id: 'all_four_buildings_complete',
    lines: [
      {
        speaker: 'Aria',
        role: 'Voice Across PIT College',
        text: '"You did it, Dev. The Science Lab, the Hostel, the Registrar Vault, and the Central Library — all four campus anchors are broken."'
      },
      {
        speaker: 'Aria',
        text: '"Now you know the whole truth about PIT College: every building was built to keep Roll 047 asleep inside an endless ordinary day."'
      },
      {
        speaker: 'Dev',
        role: 'Memory Resonance Awakened',
        text: 'I can feel every fragment clicking together — Dr. Menon’s pond water, Room 204, the HOD’s register, and Aria’s warning. Whatever waits beyond the Pond Ritual, I am ready for it.'
      }
    ]
  }
};
