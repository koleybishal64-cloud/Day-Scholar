import type { DialogueSequence, InventoryItem, ObjectiveData } from '../types';

/**
 * PHASE 2 — NORMAL COLLEGE LIFE STORY DATA
 * NOTE: Structured cleanly so exact dialogues from the user's DAY SCHOLAR script can replace
 * any line below directly without touching 3D scenes, NPCs, or gameplay systems.
 */

export const ITEMS: Record<string, InventoryItem> = {
  college_id: {
    id: 'college_id',
    name: 'College ID Card',
    description: 'Dev — First Year Engineering (Day Scholar). Required at the main gate.'
  },
  bus_pass: {
    id: 'bus_pass',
    name: 'Monthly Bus Pass',
    description: 'Route 14B — Town Square to Engineering College Stop.'
  },
  notes: {
    id: 'notes',
    name: 'Physics Notebook',
    description: 'Handwritten notes with a strange torn page at the back.'
  },
  gate_key: {
    id: 'gate_key',
    name: 'Heavy Brass Gate Key',
    description: 'Unlocks the main iron gate after 6:30 PM. Found inside Room 104.'
  },
  ritual_tome: {
    id: 'ritual_tome',
    name: 'Restricted Archive Tome',
    description: 'Bound in damp black linen. Lists names of students who never signed out.'
  },
  pond_vessel: {
    id: 'pond_vessel',
    name: 'Moonwater Memory Seal',
    description: 'Awakened during the Pond Ritual with Aria. Opens the path to the Bosses.'
  }
};

export const OBJECTIVES: Record<string, ObjectiveData> = {
  bedroom_get_ready: {
    id: 'bedroom_get_ready',
    title: 'Get Ready for College',
    hint: 'Pick up your College ID from the study desk, then grab your Bus Pass.'
  },
  bedroom_leave: {
    id: 'bedroom_leave',
    title: 'Head to the Bus Stop',
    hint: 'Exit through your bedroom door before you miss the morning bus.'
  },
  bus_stop_board: {
    id: 'bus_stop_board',
    title: 'Board the College Bus',
    hint: 'Walk to the waiting Route 14B bus and press E to board.'
  },
  bus_ride: {
    id: 'bus_ride',
    title: 'On the Way to College',
    hint: 'Hold tight — almost at the main gate.'
  },
  campus_meet_friends: {
    id: 'campus_meet_friends',
    title: 'Meet Kunal & Ishan',
    hint: 'Walk through the main gate and find your friends in the courtyard.'
  },
  campus_meet_shetal: {
    id: 'campus_meet_shetal',
    title: 'Say Hello to Shetal',
    hint: 'Shetal is waiting near the Academic Block veranda steps.'
  },
  campus_attend_class: {
    id: 'campus_attend_class',
    title: 'Attend Room 104 Lecture',
    hint: 'Open Room 104’s door and speak with the Professor at the podium.'
  },
  campus_dusk_shift: {
    id: 'campus_dusk_shift',
    title: 'Leave Before 6:30 PM',
    hint: 'Check the notice board, canteen, pond — or ring the veranda bell to trigger After Hours.'
  },
  phase2_done: {
    id: 'phase2_done',
    title: 'Phase 2 Complete — After Hours',
    hint: 'Explore the transformed campus! Press F for your flashlight and C to crouch.'
  },
  horror_find_key: {
    id: 'horror_find_key',
    title: 'Avoid the Gatekeeper',
    hint: 'Sneak into Room 104 and grab the Brass Gate Key from the podium. Hide with [E] inside lockers!'
  },
  horror_unlock_gate: {
    id: 'horror_unlock_gate',
    title: 'Unlock the Main Gate',
    hint: 'Make it back to the locked iron gate without letting the Gatekeeper catch you.'
  },
  phase3_done: {
    id: 'phase3_done',
    title: 'Meet Aria & Enter the Library',
    hint: 'A pale figure waits near the Academic Block’s left wing door — Restricted Library.'
  },
  library_explore: {
    id: 'library_explore',
    title: 'Search the Restricted Library',
    hint: 'Speak with Aria and claim the Archive Tome to awaken your 4 abilities.'
  },
  pond_ritual: {
    id: 'pond_ritual',
    title: 'Complete the Pond Ritual',
    hint: 'Return to the College Pond steps and activate the glowing ritual ring. Try keys [1]–[4]!'
  },
  phase4_done: {
    id: 'phase4_done',
    title: 'Enter the Auditorium',
    hint: 'A crimson seal glows on the Academic Block’s right veranda wing. Confront all 7 bosses inside.'
  },
  auditorium_bosses: {
    id: 'auditorium_bosses',
    title: 'Break the Seven Seals',
    hint: 'Defeat the boss using [1]–[4] abilities. Jump [Space] over rings & grab golden Memory Orbs!'
  },
  phase5_done: {
    id: 'phase5_done',
    title: 'Enter the Other Dimension',
    hint: 'All 7 seals are shattered. Step through the torn rift at the center of the stage!'
  },
  dimension_anchors: {
    id: 'dimension_anchors',
    title: 'Reclaim Your Friends’ Memories',
    hint: 'Walk along the floating slabs and stabilize all 3 glowing Memory Fragments (Kunal, Ishan, Shetal).'
  },
  dimension_aria: {
    id: 'dimension_aria',
    title: 'Face Aria at the Altar',
    hint: 'Speak with Aria under the pale light to learn the truth.'
  },
  hospital_awake: {
    id: 'hospital_awake',
    title: 'Wake Up',
    hint: 'Speak with Kunal, Ishan, and Shetal beside your bed — then look toward the corridor door.'
  }
};

export const DIALOGUES: Record<string, DialogueSequence> = {
  bedroom_intro: {
    id: 'bedroom_intro',
    lines: [
      {
        speaker: 'Dev',
        role: 'Day Scholar • Morning',
        text: '7:40 AM already... If I miss the 14B bus again, I’ll be standing outside the gate explaining myself to the Watchman.'
      },
      {
        speaker: 'Dev',
        role: 'Day Scholar • Morning',
        text: 'My College ID should be on the study desk, and the bus pass is near the bed.'
      }
    ]
  },
  pickup_id: {
    id: 'pickup_id',
    lines: [
      {
        speaker: 'Dev',
        text: 'Got my ID card and backpack. Feels heavier today with the physics records stuffed inside.'
      }
    ]
  },
  pickup_pass: {
    id: 'pickup_pass',
    lines: [
      {
        speaker: 'Dev',
        text: 'Monthly bus pass — barely holding together in its plastic sleeve. Alright, time to head out.'
      }
    ]
  },
  bedroom_bed: {
    id: 'bedroom_bed',
    lines: [
      {
        speaker: 'Dev',
        text: 'I had that weird dream about a dark college corridor again. Can’t even remember what was at the end of it.'
      }
    ]
  },
  bedroom_door_locked: {
    id: 'bedroom_door_locked',
    lines: [
      {
        speaker: 'Dev',
        text: 'Wait — I shouldn’t leave without my College ID Card and Bus Pass.'
      }
    ]
  },
  bus_stop_arrival: {
    id: 'bus_stop_arrival',
    lines: [
      {
        speaker: 'Dev',
        role: 'Morning Bus Stop',
        text: 'Morning air smells like wet asphalt and tea from the corner stall. Good — the 14B college bus is right there.'
      }
    ]
  },
  bus_commuter: {
    id: 'bus_commuter',
    lines: [
      {
        speaker: 'Waiting Student',
        text: 'Hurry up if you want a spot near the rails. It’s packed all the way past the main junction.'
      }
    ]
  },
  bus_ride_seq: {
    id: 'bus_ride_seq',
    lines: [
      {
        speaker: 'Conductor',
        text: 'Move inside, move inside! College Stop coming up next — keep your passes ready!'
      },
      {
        speaker: 'Dev',
        role: 'Inside Route 14B',
        text: 'Every morning it’s the same rattle of steel handles, engine smoke, and half-asleep students clutching backpacks.'
      },
      {
        speaker: 'Dev',
        role: 'Inside Route 14B',
        text: 'For a second, looking out the window, I swear the sky went gray... No, just morning haze. We’re here.'
      }
    ]
  },
  campus_arrival: {
    id: 'campus_arrival',
    lines: [
      {
        speaker: 'Dev',
        role: 'College Entrance',
        text: 'Made it on time. Kunal and Ishan are usually hanging out by the flagpole before the first bell.'
      }
    ]
  },
  meet_kunal_ishan: {
    id: 'meet_kunal_ishan',
    lines: [
      {
        speaker: 'Kunal',
        role: 'Best Friend',
        text: 'Look who finally survived the 14B bus! Still wearing that ID like it’s a medal, Dev?'
      },
      {
        speaker: 'Ishan',
        role: 'Best Friend',
        text: 'Bro, you missed the fun — the Watchman swore he heard footsteps in the closed library wing last night. Classic campus rumour.'
      },
      {
        speaker: 'Dev',
        text: 'You guys never skip a ghost story before 9 AM. Have you seen Shetal?'
      },
      {
        speaker: 'Kunal',
        text: 'Yeah, she’s waiting near the Academic Block steps. Go say hi before lecture starts — we’ll save seats in Room 104.'
      }
    ]
  },
  meet_shetal: {
    id: 'meet_shetal',
    lines: [
      {
        speaker: 'Shetal',
        role: 'Classmate & Close Friend',
        text: 'Hey, Dev! You actually beat the bell today. Rough commute?'
      },
      {
        speaker: 'Dev',
        text: 'Just the usual standing room only. Did you finish the physics assignment?'
      },
      {
        speaker: 'Shetal',
        text: 'Barely — grab a look at my notes later in the canteen. Come on, the Professor is already inside Room 104.'
      }
    ]
  },
  professor_lecture: {
    id: 'professor_lecture',
    lines: [
      {
        speaker: 'Professor Verma',
        role: 'Engineering Physics',
        text: 'Close the door and take your seats. Today we’re covering harmonic motion — and remember, attendance stays strictly monitored.'
      },
      {
        speaker: 'Professor Verma',
        role: 'Engineering Physics',
        text: 'Also, a reminder from the HOD’s office: all day scholars must vacate the campus before 6:30 PM. No exceptions.'
      },
      {
        speaker: 'Dev',
        text: 'Something about the way the afternoon light just shifted outside feels strange... Almost like hours passed in a blink.'
      }
    ]
  },
  notice_board: {
    id: 'notice_board',
    lines: [
      {
        speaker: 'Campus Notice Board',
        text: 'CIRCULAR: All day scholars must vacate the academic block before 6:30 PM. Attendance below 75% will be reported to the HOD.'
      },
      {
        speaker: 'Dev',
        text: 'Someone pinned a smaller slip underneath... "Restricted Library key remains with the Watchman after dusk."'
      }
    ]
  },
  classroom_board: {
    id: 'classroom_board',
    lines: [
      {
        speaker: 'Room 104 Blackboard',
        text: 'Physics equations cover the slate. In the bottom corner, written in faint red-tinted chalk: "DO NOT STAY AFTER 6:30 PM."'
      },
      {
        speaker: 'Dev',
        text: 'That handwriting wasn’t there during morning lecture...'
      }
    ]
  },
  canteen: {
    id: 'canteen',
    lines: [
      {
        speaker: 'Campus Canteen',
        text: 'The benches smell faintly of ginger chai and rain-damp concrete.'
      },
      {
        speaker: 'Dev',
        text: 'Kunal, Ishan, Shetal, and I laugh away entire free periods right here. I hope things stay this normal.'
      }
    ]
  },
  pond: {
    id: 'pond',
    lines: [
      {
        speaker: 'College Pond',
        text: 'Dark still water reflects the sky. A cold draft brushes past the concrete steps leading down to the edge.'
      },
      {
        speaker: 'Dev',
        text: 'Even during the day, the water looks unusually deep and quiet.'
      }
    ]
  },
  watchman_cabin: {
    id: 'watchman_cabin',
    lines: [
      {
        speaker: 'Watchman',
        role: 'Campus Security',
        text: 'Morning, Dev. Keep your ID visible. And don’t stay wandering near the pond or the old library after dusk.'
      },
      {
        speaker: 'Dev',
        text: 'Why? Is something locked up there?'
      },
      {
        speaker: 'Watchman',
        text: 'Just finish your classes and catch the evening bus home, son.'
      }
    ]
  },
  horror_preview: {
    id: 'horror_preview',
    lines: [
      {
        speaker: 'Atmosphere Shift',
        text: 'The main iron gate slams shut behind you. Cold night fog swallows the courtyard.'
      },
      {
        speaker: 'Dev',
        text: 'Wait — that lantern moving past the flagpole... That isn’t the Watchman! I need to crouch [C], turn off my flashlight [F] near him, and hide [E] in the lockers!'
      },
      {
        speaker: 'Dev',
        text: 'The spare Brass Gate Key is kept inside Room 104’s podium. Stay out of his lantern beam.'
      }
    ]
  },
  gate_locked: {
    id: 'gate_locked',
    lines: [
      {
        speaker: 'Locked Main Gate',
        text: 'Heavy iron chains rattle against the padlock. It’s sealed from the outside — I need the spare Brass Gate Key from Room 104.'
      }
    ]
  },
  found_gate_key: {
    id: 'found_gate_key',
    lines: [
      {
        speaker: 'Dev',
        text: 'Got the heavy Brass Gate Key! Now slip back to the main gate before the Gatekeeper cuts off the courtyard.'
      }
    ]
  },
  unlocked_gate: {
    id: 'unlocked_gate',
    lines: [
      {
        speaker: 'Dev',
        text: 'The padlock clicks open! Wait... the fog outside the gate isn’t clearing. A pale silhouette stands near the bus stop — and the campus still isn’t letting me go.'
      },
      {
        speaker: 'Phase 3 Complete',
        text: 'You survived the Gatekeeper’s patrol! Next chapter: Phase 4 — Aria, the Restricted Library, Pond Ritual, and Special Abilities.'
      }
    ]
  },
  gatekeeper_spotted_hide: {
    id: 'gatekeeper_spotted_hide',
    lines: [
      {
        speaker: 'Dev',
        text: 'He saw me duck in here! Run!'
      }
    ]
  },
  dimension_intro: {
    id: 'dimension_intro',
    lines: [
      {
        speaker: 'Dev',
        role: 'The Other Dimension',
        text: 'The floor is gone... classrooms, desks, clocks — the entire college is drifting apart inside this void.'
      },
      {
        speaker: 'Aria',
        role: 'Echo Across the Void',
        text: 'Kunal, Ishan, and Shetal are still anchored here. Reclaim all three glowing Memory Fragments, then meet me at the far altar.'
      }
    ]
  },
  memory_kunal: {
    id: 'memory_kunal',
    lines: [
      {
        speaker: 'Memory — Kunal',
        role: 'Friendship Echo',
        text: '“Still wearing that ID like a medal, Dev? Come on, bus leaves in five — don’t leave us hanging!”'
      },
      {
        speaker: 'Dev',
        text: 'Hold on, Kunal. I’m bringing everyone back.'
      }
    ]
  },
  memory_ishan: {
    id: 'memory_ishan',
    lines: [
      {
        speaker: 'Memory — Ishan',
        role: 'Friendship Echo',
        text: '“Remember how we laughed through half the physics lecture? Wake up, bro — the canteen chai is getting cold.”'
      },
      {
        speaker: 'Dev',
        text: 'I can hear him clearly now... the void feels thinner.'
      }
    ]
  },
  memory_shetal: {
    id: 'memory_shetal',
    lines: [
      {
        speaker: 'Memory — Shetal',
        role: 'Warmth Echo',
        text: '“You actually beat the bell today, Dev. Don’t stay after 6:30 PM... just come back to us.”'
      },
      {
        speaker: 'Dev',
        text: 'Shetal... wait for me. Aria is waiting at the end of the bridge!'
      }
    ]
  },
  dimension_final_battle_clear: {
    id: 'dimension_final_battle_clear',
    lines: [
      {
        speaker: 'Dimension Shatters',
        text: 'A blinding chord rings through the abyss. The crimson fog splits wide open under a single beam of pale daylight.'
      }
    ]
  },
  aria_revelation: {
    id: 'aria_revelation',
    lines: [
      {
        speaker: 'Aria',
        role: 'The Truth',
        text: 'Look at the fragments you carried here, Dev. You stopped being afraid of what waits after 6:30 PM.'
      },
      {
        speaker: 'Dev',
        text: 'Aria... tell me the truth. Who are you really?'
      },
      {
        speaker: 'Aria',
        role: 'The Truth',
        text: 'I am the part of your own memory that refused to let the dark take you. Every morning bus ride, every doorway, every bell — you were never trapped in the college alone.'
      },
      {
        speaker: 'Aria',
        role: 'The Truth',
        text: 'You’ve been lying in the quiet white room since the evening accident outside the gate. Open your eyes, Day Scholar. They’re all waiting for you.'
      }
    ]
  },
  hospital_wakeup: {
    id: 'hospital_wakeup',
    lines: [
      {
        speaker: 'Kunal',
        role: 'By Your Bed',
        text: 'Dev! Bro — he’s awake! Call the nurse, quick!'
      },
      {
        speaker: 'Ishan',
        role: 'By Your Bed',
        text: 'You scared the life out of us, man. You collapsed near the bus stop right after college.'
      },
      {
        speaker: 'Shetal',
        role: 'By Your Bed',
        text: 'You’re safe now, Dev. We stayed right here the whole time.'
      },
      {
        speaker: 'Dev',
        text: 'Kunal... Ishan... Shetal... Was all of it just a dream inside my head?'
      }
    ]
  },
  hod_final_smile: {
    id: 'hod_final_smile',
    lines: [
      {
        speaker: 'Dev',
        role: 'Hospital Corridor',
        text: 'Wait... who is standing outside the glass door?'
      },
      {
        speaker: 'HOD',
        role: 'Standing in the Corridor',
        text: 'Good morning, Dev. Glad to see you’re feeling better... I trust you’ll be on time for roll call tomorrow.'
      },
      {
        speaker: 'Dev',
        text: 'That smile... that exact cold smile from the auditorium. It wasn’t just a dream.'
      }
    ]
  },
  aria_gate_encounter: {
    id: 'aria_gate_encounter',
    lines: [
      {
        speaker: 'Aria',
        role: 'Mysterious Voice',
        text: 'You really thought unlocking the iron gate would let you go home, Dev?'
      },
      {
        speaker: 'Dev',
        text: 'Who are you? Wait... I’ve seen you before — in the corridor from my dream.'
      },
      {
        speaker: 'Aria',
        role: 'Mysterious Voice',
        text: 'The campus holds seven seals born from memory and fear. Meet me inside the Restricted Library wing — I’ll show you how to fight back.'
      }
    ]
  },
  aria_library: {
    id: 'aria_library',
    lines: [
      {
        speaker: 'Aria',
        role: 'Guide Between Memories',
        text: 'Every night after 6:30 PM, the college remembers what it tried to bury. Fear feeds the things hunting you.'
      },
      {
        speaker: 'Aria',
        role: 'Guide Between Memories',
        text: 'Take the Archive Tome on the central pedestal. Let your own memories answer back — four gifts will awaken inside you.'
      },
      {
        speaker: 'Dev',
        text: 'Why are you helping me, Aria? Do you even go to this college?'
      },
      {
        speaker: 'Aria',
        text: 'Not yet... or maybe not anymore. Read the tome, then meet me at the Pond steps.'
      }
    ]
  },
  claim_ritual_tome: {
    id: 'claim_ritual_tome',
    lines: [
      {
        speaker: 'Abilities Awakened',
        text: '[1] Echo Sense reveals threats and clues through the fog.  [2] Pulse Break stuns nearby enemies with a shockwave.'
      },
      {
        speaker: 'Abilities Awakened',
        text: '[3] Mindflare blinds pursuers ahead of you.  [4] Memory Resist calms Stress and shields your mind.'
      },
      {
        speaker: 'Dev',
        text: 'My head is ringing... but everything feels sharper now. Time to head back to the College Pond for the ritual.'
      }
    ]
  },
  library_shelf_clue: {
    id: 'library_shelf_clue',
    lines: [
      {
        speaker: 'Restricted Register',
        text: 'Old attendance books fill this shelf. Half the ink is faded, yet seven names repeat across decades: Roll Caller, Mirror Bride, Sheela, Prakash, Kabir, HOD... Principal.'
      }
    ]
  },
  pond_ritual_scene: {
    id: 'pond_ritual_scene',
    lines: [
      {
        speaker: 'Aria',
        role: 'By the Ritual Water',
        text: 'Step close to the reflection, Dev. Press your memory against the water before the seal closes.'
      },
      {
        speaker: 'Dev',
        text: 'The ripples aren’t mine... I can hear roll call echoing up from underneath the pond!'
      },
      {
        speaker: 'Aria',
        text: 'Good. You broke the outer veil. The path to the entities — the ones trapping Kunal, Ishan, and Shetal — is opening.'
      },
      {
        speaker: 'Phase 4 Complete',
        text: 'The Pond Ritual is complete! Next chapter: Phase 5 — Boss Battles (Roll Caller, Mirror Bride, Sheela’s Mask, Prakash, Kabir, HOD, and Principal).'
      }
    ]
  }
};
