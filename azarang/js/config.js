// Central tunables. To use the Tripo hatchling, set DRAGON_MODEL to its path (e.g. 'models/hatchling.glb').
export const CONFIG = {
  DRAGON_MODEL: null, // swap line: 'models/hatchling.glb'
  VERSION: '1.0.0',
  MAX_DPR: 1.5,
  WORLD_R: 92,          // walkable radius (mist wall sits at 95)
  NEST: { x: 7, z: 3 },
  TEMPLE: { x: 0, z: 14 },
  ARENA: { x: 0, z: 62, r: 19 },
  HIVE: { x: -9, z: 61 },       // ground point under the boss-arena hive
  LOG: { x: 11, z: 70 },        // log resting on slope; rolls toward LOG_END
  LOG_END: { x: 5, z: 59 },
};

export const ELEMENTS = {
  fire:      { fa: 'آتش',   src: 'سنگ گدازه',  skin: 0xd8542c, accent: 0xffb347, belly: 0xf3d3a0, breath: 0xff7a1a, glow: 0xff9a3c },
  ice:       { fa: 'یخ',    src: 'چشمه‌ی ماه', skin: 0x6fb3d9, accent: 0xe6f6ff, belly: 0xe8f1f2, breath: 0x9fe8ff, glow: 0xbff2ff },
  lightning: { fa: 'صاعقه', src: 'کریستال طوفان', skin: 0x7a5cc9, accent: 0xffe45c, belly: 0xe9dcf5, breath: 0xfff27a, glow: 0xd9b8ff },
  nature:    { fa: 'طبیعت', src: 'ریشه‌ی خزه‌ای', skin: 0x5d9e4f, accent: 0xd8f07a, belly: 0xeee3b0, breath: 0x9bff6a, glow: 0xb8ff8a },
};

// Foods: raw / cooked effects. dur in seconds.
export const FOODS = {
  berry:    { fa: 'توت شب‌تاب',      icon: '🫐', hunger: 14, mood: 6,  cooked: { fa: 'توت برشته', hunger: 18, mood: 8, buff: 'sight', buffFa: 'دید در مه', dur: 60 }, rawBuffFa: 'شادی کم', mutation: 'glow',   mutFa: 'خال‌های درخشان' },
  fish:     { fa: 'ماهی نقره‌ای رود', icon: '🐟', hunger: 24, mood: 2,  cooked: { fa: 'ماهی کبابی', hunger: 28, mood: 6, buff: 'speed', buffFa: 'سرعت بیشتر', dur: 45 }, rawBuffFa: 'سیری خوب', mutation: 'fin', mutFa: 'باله روی دُم' },
  meat:     { fa: 'گوشت گراز خاردار', icon: '🍖', hunger: 38, mood: -4, cooked: { fa: 'کباب گراز', hunger: 45, mood: 5, buff: 'strength', buffFa: 'گاز قوی‌تر', dur: 60 }, rawBuffFa: 'خیلی سیر، کمی بدخلق', mutation: 'spikes', mutFa: 'تنومندی و خار شانه' },
  mushroom: { fa: 'قارچ آتشین',       icon: '🍄', hunger: 8,  mood: -6, energy: 20, cooked: { fa: 'قارچ دودی', hunger: 10, mood: 4, buff: 'breath', buffFa: 'نفس ارزان‌تر', dur: 60 }, rawBuffFa: 'انرژی، ولی تند!', mutation: 'smoke', mutFa: 'دود از سوراخ بینی' },
  honey:    { fa: 'عسل زنبور غول',    icon: '🍯', hunger: 12, mood: 22, energy: 10, cooked: { fa: 'عسل کاراملی', hunger: 15, mood: 15, heal: 35, buff: 'regen', buffFa: 'درمان', dur: 20 }, rawBuffFa: 'شادی زیاد', mutation: 'golden', mutFa: 'فلس‌های طلایی' },
};
export const MUTATION_AT = 3; // eat a food this many times (raw or cooked) to mutate
