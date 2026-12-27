import type { AbilityId, BossId, DialogueSequence } from '../types';

export interface BossDefinition {
  id: BossId;
  order: number;
  name: string;
  title: string;
  maxHp: number;
  speed: number;
  weakness: AbilityId;
  weaknessHint: string;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  accentHex: string;
  fogColor: number;
  scale: number;
  attackInterval: number;
  patterns: Array<'ring' | 'orb' | 'zone' | 'dash'>;
  intro: DialogueSequence;
  defeat: DialogueSequence;
}

export const BOSS_ORDER: BossId[] = [
  'roll_caller',
  'mirror_bride',
  'sheela_mask',
  'prakash_whisperer',
  'kabir_puppet',
  'hod',
  'principal'
];

export const BOSS_DEFINITIONS: Record<BossId, BossDefinition> = {
  roll_caller: {
    id: 'roll_caller',
    order: 1,
    name: 'Roll Caller',
    title: 'Keeper of Forgotten Attendance',
    maxHp: 160,
    speed: 2.3,
    weakness: 'echo_sense',
    weaknessHint: 'Counter: [1] Echo Sense → [2] Pulse Break',
    primaryColor: 0x1e2b2b,
    secondaryColor: 0xc2c8bd,
    accentColor: 0x58d4b2,
    accentHex: '#58d4b2',
    fogColor: 0x0b1616,
    scale: 1.15,
    attackInterval: 3.1,
    patterns: ['ring', 'zone', 'orb'],
    intro: {
      id: 'boss_roll_caller_intro',
      lines: [
        {
          speaker: 'Roll Caller',
          role: 'First Seal • Auditorium',
          text: 'Roll number... zero. Dev. You never signed out before 6:30 PM.'
        },
        {
          speaker: 'Aria',
          role: 'Memory Voice',
          text: 'Use [1] Echo Sense to expose his true name, then shatter him with [2] Pulse Break or [3] Mindflare! Jump [Space] over red floor rings!'
        }
      ]
    },
    defeat: {
      id: 'boss_roll_caller_defeat',
      lines: [
        {
          speaker: 'Roll Caller',
          text: 'Marked... absent... at last...'
        },
        {
          speaker: 'Dev',
          text: 'The attendance book crumbles into dry ash. One seal down... the mirrors along the stage are beginning to crack.'
        }
      ]
    }
  },
  mirror_bride: {
    id: 'mirror_bride',
    order: 2,
    name: 'Mirror Bride',
    title: 'Reflection Behind the Glass',
    maxHp: 190,
    speed: 2.65,
    weakness: 'mindflare',
    weaknessHint: 'Counter: [3] Mindflare → [2] Pulse Break',
    primaryColor: 0xdfd8d5,
    secondaryColor: 0x8f2433,
    accentColor: 0xe66580,
    accentHex: '#e66580',
    fogColor: 0x180b10,
    scale: 1.08,
    attackInterval: 2.7,
    patterns: ['orb', 'dash', 'zone'],
    intro: {
      id: 'boss_mirror_bride_intro',
      lines: [
        {
          speaker: 'Mirror Bride',
          role: 'Second Seal • Auditorium',
          text: 'Look closely... which face inside the glass belongs to you, Dev?'
        },
        {
          speaker: 'Aria',
          role: 'Memory Voice',
          text: 'Blind her mirror shards with [3] Mindflare! Use golden Memory Orbs on the floor to heal and reset your cooldowns.'
        }
      ]
    },
    defeat: {
      id: 'boss_mirror_bride_defeat',
      lines: [
        {
          speaker: 'Mirror Bride',
          text: 'Shattered... finally... nobody left to look back...'
        },
        {
          speaker: 'Dev',
          text: 'Silver glass drifts down like snow. Something painted and smiling is floating out from behind the velvet curtain.'
        }
      ]
    }
  },
  sheela_mask: {
    id: 'sheela_mask',
    order: 3,
    name: "Sheela's Mask",
    title: 'Two Faces of the Corridor',
    maxHp: 210,
    speed: 2.9,
    weakness: 'memory_resist',
    weaknessHint: 'Counter: [4] Memory Resist → [2] Pulse Break',
    primaryColor: 0xd9a77a,
    secondaryColor: 0x4b1d28,
    accentColor: 0xf2b45e,
    accentHex: '#f2b45e',
    fogColor: 0x1a120a,
    scale: 1.2,
    attackInterval: 2.55,
    patterns: ['dash', 'ring', 'orb'],
    intro: {
      id: 'boss_sheela_intro',
      lines: [
        {
          speaker: "Sheela's Mask",
          role: 'Third Seal • Auditorium',
          text: 'One side weeps for who you lost. The other grins for who stayed behind.'
        },
        {
          speaker: 'Aria',
          role: 'Memory Voice',
          text: 'Shield your mind with [4] Memory Resist to counter her psychic glare, then strike hard!'
        }
      ]
    },
    defeat: {
      id: 'boss_sheela_defeat',
      lines: [
        {
          speaker: "Sheela's Mask",
          text: 'I only wanted... someone to remember my real face...'
        },
        {
          speaker: 'Dev',
          text: 'The painted mask splits quietly down the middle. The lights drop out as low whispering fills the seats.'
        }
      ]
    }
  },
  prakash_whisperer: {
    id: 'prakash_whisperer',
    order: 4,
    name: 'Prakash the Whisperer',
    title: 'Voice Beneath the Library',
    maxHp: 225,
    speed: 3.1,
    weakness: 'echo_sense',
    weaknessHint: 'Counter: [1] Echo Sense → [3] Mindflare',
    primaryColor: 0x1b1a2a,
    secondaryColor: 0x4e4268,
    accentColor: 0x9b7cff,
    accentHex: '#9b7cff',
    fogColor: 0x0e0a1a,
    scale: 1.12,
    attackInterval: 2.4,
    patterns: ['zone', 'orb', 'ring'],
    intro: {
      id: 'boss_prakash_intro',
      lines: [
        {
          speaker: 'Prakash the Whisperer',
          role: 'Fourth Seal • Auditorium',
          text: 'Every rumour in the canteen... every voice behind the pond... they all passed through my teeth first.'
        },
        {
          speaker: 'Aria',
          role: 'Memory Voice',
          text: 'Track him through the shadows with [1] Echo Sense and break his casting circles with [3] Mindflare!'
        }
      ]
    },
    defeat: {
      id: 'boss_prakash_defeat',
      lines: [
        {
          speaker: 'Prakash the Whisperer',
          text: 'Quiet... at long last... the hall is quiet...'
        },
        {
          speaker: 'Dev',
          text: 'The whispers fade — replaced by the sharp snap of wooden joints pulled tight from the rafters.'
        }
      ]
    }
  },
  kabir_puppet: {
    id: 'kabir_puppet',
    order: 5,
    name: 'Kabir the Puppet Son',
    title: 'Bound by Crimson Strings',
    maxHp: 245,
    speed: 3.35,
    weakness: 'pulse_break',
    weaknessHint: 'Counter: [2] Pulse Break → [3] Mindflare',
    primaryColor: 0x6b4730,
    secondaryColor: 0x9e1f26,
    accentColor: 0xff5a4f,
    accentHex: '#ff5a4f',
    fogColor: 0x1b0b0b,
    scale: 1.18,
    attackInterval: 2.25,
    patterns: ['dash', 'orb', 'ring', 'zone'],
    intro: {
      id: 'boss_kabir_intro',
      lines: [
        {
          speaker: 'Kabir the Puppet Son',
          role: 'Fifth Seal • Auditorium',
          text: 'Don’t laugh! I only move when they tug the strings... just like every student here.'
        },
        {
          speaker: 'Aria',
          role: 'Memory Voice',
          text: 'Snap his crimson strings with [2] Pulse Break when he lunges in!'
        }
      ]
    },
    defeat: {
      id: 'boss_kabir_defeat',
      lines: [
        {
          speaker: 'Kabir the Puppet Son',
          text: 'No more strings... I can finally sit down...'
        },
        {
          speaker: 'Dev',
          text: 'Every red thread snaps cleanly into the dark. Heavy footsteps echo down the center aisle — measured, calm, authoritative.'
        }
      ]
    }
  },
  hod: {
    id: 'hod',
    order: 6,
    name: 'The HOD',
    title: 'Architect of Discipline',
    maxHp: 280,
    speed: 2.85,
    weakness: 'mindflare',
    weaknessHint: 'Counter: [3] Mindflare → [2] Pulse Break',
    primaryColor: 0x1f242c,
    secondaryColor: 0xc99c4a,
    accentColor: 0xffc864,
    accentHex: '#ffc864',
    fogColor: 0x14120c,
    scale: 1.24,
    attackInterval: 2.1,
    patterns: ['ring', 'zone', 'orb', 'dash'],
    intro: {
      id: 'boss_hod_intro',
      lines: [
        {
          speaker: 'HOD',
          role: 'Sixth Seal • Auditorium',
          text: 'Impressive attendance, Dev. Yet you stayed well past 6:30 PM without my signature.'
        },
        {
          speaker: 'Dev',
          text: 'You knew about all of this! Why are you trapping students in here?'
        },
        {
          speaker: 'HOD',
          text: 'Order requires sacrifice. And you haven’t even met the man behind the final office door.'
        }
      ]
    },
    defeat: {
      id: 'boss_hod_defeat',
      lines: [
        {
          speaker: 'HOD',
          text: 'You broke my ledger... yet look closely, Dev. I am still smiling.'
        },
        {
          speaker: 'Dev',
          text: 'Wait — that cold, calm smile... before I can reach him, the stage splits open beneath a towering crimson halo.'
        }
      ]
    }
  },
  principal: {
    id: 'principal',
    order: 7,
    name: 'The Principal',
    title: 'Sovereign of the Seventh Seal',
    maxHp: 350,
    speed: 3.15,
    weakness: 'echo_sense',
    weaknessHint: 'Counter: Use All 4 Abilities ([1]–[4]) & Dodge Rings!',
    primaryColor: 0x140d14,
    secondaryColor: 0x8a1c28,
    accentColor: 0xff3f4d,
    accentHex: '#ff3f4d',
    fogColor: 0x140608,
    scale: 1.4,
    attackInterval: 1.85,
    patterns: ['ring', 'orb', 'zone', 'dash'],
    intro: {
      id: 'boss_principal_intro',
      lines: [
        {
          speaker: 'The Principal',
          role: 'Final Seal • Auditorium Throne',
          text: 'Every bell, every rule, every memory swallowed by these walls leads back to my chair, Day Scholar.'
        },
        {
          speaker: 'Aria',
          role: 'Memory Voice',
          text: 'This is the final battle before the other dimension tears open! Give it everything you have!'
        }
      ]
    },
    defeat: {
      id: 'boss_principal_defeat',
      lines: [
        {
          speaker: 'The Principal',
          text: 'Seven seals... broken... then let the waking world judge what remains of your mind...'
        },
        {
          speaker: 'Phase 5 Complete',
          text: 'All 7 bosses are defeated! The curtains tear open into the Other Dimension. Ready for Phase 6 — Final Story, Aria’s Revelation, Hospital Scene & HOD’s Final Smile.'
        }
      ]
    }
  }
};
