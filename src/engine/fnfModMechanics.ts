export type ModPlatform = 'GameBanana' | 'itch.io' | 'Game Jolt' | 'Steam' | 'Newgrounds';

export type ModMechanicEffect =
  | 'sway'
  | 'wave'
  | 'bounce'
  | 'drunk'
  | 'tilt'
  | 'zoomPulse'
  | 'quake'
  | 'speedSurge'
  | 'flashPulse'
  | 'vignette'
  | 'hueShift'
  | 'ghostFade'
  | 'invertTint'
  | 'spotlight'
  | 'speedlines'
  | 'drainPulse'
  | 'healPulse'
  | 'mirrorShift'
  | 'chromatic'
  | 'heartbeat';

export interface FnfModMechanic {
  id: number;
  name: string;
  mod: string;
  platform: ModPlatform;
  emoji: string;
  color: string;
  effect: ModMechanicEffect;
}

type RawMech = [
  name: string,
  mod: string,
  platform: ModPlatform,
  emoji: string,
  color: string,
  effect: ModMechanicEffect,
];

const RAW_MOD_MECHANICS: RawMech[] = [
  // 1–30: Classic Titans (GameBanana / Game Jolt)
  ['Halo Halo Kill Notes', 'VS Tricky', 'GameBanana', '🚫', '#ef4444', 'flashPulse'],
  ['HP Gremlin Drag', 'VS Tricky', 'GameBanana', '👹', '#dc2626', 'drainPulse'],
  ['Stop Sign Pop-Up', 'VS Tricky', 'GameBanana', '🛑', '#f87171', 'quake'],
  ['Ballistic Jack Flood', 'VS Whitty', 'GameBanana', '💣', '#f97316', 'quake'],
  ['Thermonuclear Screen Shake', 'VS Whitty', 'GameBanana', '💥', '#fb923c', 'zoomPulse'],
  ['Bullet Warning Shot', 'VS Pico / Online', 'GameBanana', '🔫', '#22c55e', 'flashPulse'],
  ['Casanova Arrow Tilt', 'Mid-Fight Masses', 'GameBanana', '😈', '#f472b6', 'tilt'],
  ['Gospel Choir Zoom', 'Mid-Fight Masses', 'GameBanana', '⛪', '#e879f9', 'zoomPulse'],
  ['Fading Smoke Notes', 'Smoke Em Out Struggle', 'GameBanana', '💨', '#10b981', 'ghostFade'],
  ['Zardy Vine Sway', 'Foolhardy', 'GameBanana', '🎃', '#f59e0b', 'sway'],
  ['Bushwhack Cable Split', 'VS Zardy', 'GameBanana', '🌾', '#d97706', 'wave'],
  ['Health Drain Roar', 'VS Tabi', 'GameBanana', '💀', '#eab308', 'drainPulse'],
  ['Genocide Explosion Shake', 'VS Tabi', 'GameBanana', '🔥', '#ef4444', 'quake'],
  ['Void Pulse Vignette', 'VS A.G.O.T.I.', 'GameBanana', '📺', '#b91c1c', 'vignette'],
  ['Screen-Play Scroll Flip', 'VS A.G.O.T.I.', 'GameBanana', '📼', '#ef4444', 'speedSurge'],
  ['Boxing Glove Drift', 'VS Matt (Wii Funkin)', 'GameBanana', '🥊', '#f97316', 'speedlines'],
  ['Target Practice Tempo Surge', 'VS Matt (Wii Funkin)', 'GameBanana', '🎯', '#fb923c', 'speedSurge'],
  ['9-Key Shaggy Wave', 'VS Shaggy', 'GameBanana', '🟢', '#22c55e', 'wave'],
  ['God Eater Orbit Sway', 'VS Shaggy', 'GameBanana', '🌌', '#a855f7', 'drunk'],
  ['Cyber Glitch Modchart', 'VS Hex', 'GameBanana', '🤖', '#06b6d4', 'chromatic'],
  ['Detected Orbit Notes', 'VS Hex', 'GameBanana', '📡', '#22d3ee', 'sway'],
  ['Roses Pixel Scanline', 'Week 6 / FNF Base', 'Newgrounds', '🌹', '#fb7185', 'hueShift'],
  ['Thorns Spirit Tremor', 'Week 6 / FNF Base', 'Newgrounds', '👻', '#f43f5e', 'quake'],
  ['Siren Danger Alert', 'VS Impostor V4', 'GameBanana', '🚨', '#ef4444', 'flashPulse'],
  ['Sabotage Lights Out', 'VS Impostor V4', 'GameBanana', '🔦', '#64748b', 'spotlight'],
  ['Defeat Zero-Miss Tension', 'VS Impostor V4', 'GameBanana', '🔪', '#dc2626', 'vignette'],
  ['Ejected Skyfall Rush', 'VS Impostor V4', 'GameBanana', '☄️', '#22c55e', 'speedlines'],
  ['Double Kill Camera Tilt', 'VS Impostor V4', 'GameBanana', '⚔️', '#f87171', 'tilt'],
  ['Reactor Meltdown Pulse', 'VS Impostor V4', 'GameBanana', '☢️', '#fb7185', 'heartbeat'],
  ['Monika Delete Flicker', 'Doki Doki Takeover', 'GameBanana', '💚', '#34d399', 'chromatic'],

  // 31–60: Indie Cross, Creepypasta & Horror (Game Jolt / GameBanana)
  ['Blue Bone Stillness', 'Indie Cross (Sans)', 'Game Jolt', '🧊', '#38bdf8', 'vignette'],
  ['Orange Bone Dodge Surge', 'Indie Cross (Sans)', 'Game Jolt', '🟠', '#fb923c', 'flashPulse'],
  ['KR Karma Drain', 'Indie Cross (Sans)', 'Game Jolt', '💜', '#a855f7', 'drainPulse'],
  ['Gaster Blaster Beam', 'Indie Cross (Sans)', 'Game Jolt', '⚡', '#e0f2fe', 'speedlines'],
  ['Cuphead Parry Card Charge', 'Indie Cross (Cuphead)', 'Game Jolt', '🃏', '#facc15', 'healPulse'],
  ['Hadoken Peashooter Rush', 'Indie Cross (Cuphead)', 'Game Jolt', '☕', '#60a5fa', 'speedSurge'],
  ['Roundabout Curve Wave', 'Indie Cross (Cuphead)', 'Game Jolt', '🌀', '#3b82f6', 'wave'],
  ['Ink Note Blind Splash', 'Indie Cross (Bendy)', 'Game Jolt', '🖋️', '#a16207', 'vignette'],
  ['Shadow Note Avoid', 'Indie Cross (Bendy)', 'Game Jolt', '🖤', '#52525b', 'invertTint'],
  ['Nightmare Run Hallway Dash', 'Indie Cross (Bendy)', 'Game Jolt', '🏃', '#f59e0b', 'speedlines'],
  ['Static Ring Flicker', 'VS Sonic.EXE', 'GameBanana', '📺', '#ef4444', 'chromatic'],
  ['Phantom Note Drain', 'VS Sonic.EXE', 'GameBanana', '👁️', '#dc2626', 'drainPulse'],
  ['Gold Ring Shield Heal', 'VS Sonic.EXE', 'GameBanana', '💍', '#facc15', 'healPulse'],
  ['Triple Trouble Static Pulse', 'VS Sonic.EXE', 'GameBanana', '🦔', '#b91c1c', 'flashPulse'],
  ['Pendulum Rhythm Swing', 'Hypnos Lullaby', 'GameBanana', '⏳', '#fde047', 'sway'],
  ['Unown Typing Chill', 'Hypnos Lullaby', 'GameBanana', '🔤', '#94a3b8', 'vignette'],
  ['Frostbite Cold Meter', 'Hypnos Lullaby', 'GameBanana', '❄️', '#7dd3fc', 'ghostFade'],
  ['Typhlosion Warmth Glow', 'Hypnos Lullaby', 'GameBanana', '🔥', '#fb923c', 'healPulse'],
  ['Bell Toll Resonance', 'Hypnos Lullaby', 'GameBanana', '🔔', '#f59e0b', 'zoomPulse'],
  ['Purin Jigglypuff Lull', 'Hypnos Lullaby', 'GameBanana', '🎤', '#f9a8d4', 'drunk'],
  ['Poison Mushroom Sway', 'Marios Madness V2', 'GameBanana', '🍄', '#a855f7', 'drunk'],
  ['Bullet Bill Crossfire', 'Marios Madness V2', 'GameBanana', '🚀', '#ef4444', 'speedlines'],
  ['POW Block Hop Quake', 'Marios Madness V2', 'GameBanana', '🟦', '#3b82f6', 'quake'],
  ['Boo Peek-a-Boo Fade', 'Marios Madness V2', 'GameBanana', '👻', '#e2e8f0', 'ghostFade'],
  ['Lava Rising Heat Tint', 'Marios Madness V2', 'GameBanana', '🌋', '#f97316', 'hueShift'],
  ['All-Stars Curtain Zoom', 'Marios Madness V2', 'GameBanana', '⭐', '#facc15', 'zoomPulse'],
  ['Cruel Whispers Pink Flare', 'Cruel Whispers', 'Game Jolt', '🩷', '#f472b6', 'bounce'],
  ['Cruel Whispers Yellow Flare', 'Cruel Whispers', 'Game Jolt', '💛', '#facc15', 'wave'],
  ['Oblivion Warp Splash', 'Cruel Whispers', 'Game Jolt', '🕳️', '#c084fc', 'chromatic'],
  ['Freefall Abyss Speedlines', 'Cruel Whispers', 'Game Jolt', '🌠', '#38bdf8', 'speedlines'],

  // 61–90: Dave & Bambi / Modchart Chaos (GameBanana / itch.io)
  ['3D Strums Sine Drift', 'VS Dave & Bambi', 'GameBanana', '🧊', '#22c55e', 'sway'],
  ['Disruption Split-Lane Wave', 'VS Dave & Bambi: Golden Apple', 'GameBanana', '🍏', '#4ade80', 'wave'],
  ['Applecore Orbit Spin', 'VS Dave & Bambi: Golden Apple', 'GameBanana', '🍎', '#ef4444', 'drunk'],
  ['Unfairness Window Bounce', 'VS Dave & Bambi', 'GameBanana', '📐', '#f43f5e', 'bounce'],
  ['Expunged Void Inversion', 'VS Dave & Bambi', 'GameBanana', '🔺', '#dc2626', 'invertTint'],
  ['Thearchy Spam Tremor', 'Hortas Edition', 'GameBanana', '👁️‍🗨️', '#f472b6', 'quake'],
  ['Opposition Speed Warp', 'Strident Crisis', 'GameBanana', '⚡', '#ef4444', 'speedSurge'],
  ['Phonophobia Heartbeat Zoom', 'Hortas Edition', 'GameBanana', '☎️', '#b91c1c', 'heartbeat'],
  ['Ferocious Algebra Tilt', 'Golden Apple Edition', 'GameBanana', '🧮', '#facc15', 'tilt'],
  ['NotITG Drunk Modchart', 'Mirin / NotITG Pack', 'itch.io', '〰️', '#a78bfa', 'drunk'],
  ['NotITG Tipsy Bounce', 'Mirin / NotITG Pack', 'itch.io', '🎢', '#38bdf8', 'bounce'],
  ['NotITG Beat Stretch', 'Mirin / NotITG Pack', 'itch.io', '🥁', '#fb7185', 'zoomPulse'],
  ['NotITG Stealth Cloak', 'Mirin / NotITG Pack', 'itch.io', '🫥', '#94a3b8', 'ghostFade'],
  ['NotITG Tornado Twist', 'Mirin / NotITG Pack', 'itch.io', '🌪️', '#22d3ee', 'wave'],
  ['NotITG Invert Lane Shift', 'Mirin / NotITG Pack', 'itch.io', '🔀', '#e879f9', 'mirrorShift'],
  ['Tko Boxing Windup', 'VS Matt TKO', 'GameBanana', '🥊', '#f59e0b', 'quake'],
  ['Ectospasm Poison Flames', 'VS RetroSpecter', 'GameBanana', '🧪', '#22c55e', 'drainPulse'],
  ['Spectral Acid Hue', 'VS RetroSpecter', 'GameBanana', '🐉', '#10b981', 'hueShift'],
  ['Fuzzy Dice Gamble Boost', 'VS Ace', 'GameBanana', '🎲', '#60a5fa', 'healPulse'],
  ['Blizzard Wind Cross-Sway', 'VS Ace', 'GameBanana', '🌨️', '#bae6fd', 'sway'],
  ['Termination Sawblade Dodge', 'VS QT', 'GameBanana', '🪚', '#f43f5e', 'speedlines'],
  ['KB Hazard Alert Flash', 'VS QT', 'GameBanana', '⚠️', '#fbbf24', 'flashPulse'],
  ['Pincer Hook Lane Yank', 'VS QT', 'GameBanana', '🦾', '#94a3b8', 'mirrorShift'],
  ['Termination Double Speed', 'VS QT', 'GameBanana', '🏎️', '#ef4444', 'speedSurge'],
  ['Camellia Ghost Stream', 'VS Camellia', 'GameBanana', '👻', '#c084fc', 'speedlines'],
  ['Crystallized Prism Shift', 'VS Camellia', 'GameBanana', '💎', '#38bdf8', 'hueShift'],
  ['NUCLEAR-STAR Drop Zoom', 'VS Camellia', 'GameBanana', '🌟', '#facc15', 'zoomPulse'],
  ['Quaoar Stamina Pulse', 'VS Camellia', 'GameBanana', '🪐', '#818cf8', 'heartbeat'],
  ['Bushfire Flicker Notes', 'VS Kapi', 'GameBanana', '🐾', '#f472b6', 'bounce'],
  ['DDR Pad Spin Tilt', 'VS Kapi', 'GameBanana', '🕹️', '#a855f7', 'tilt'],

  // 91–120: itch.io Gems & Creative Experimental Mods
  ['Paper Flip Shader Sway', 'Paper Funkin', 'itch.io', '📄', '#f1f5f9', 'sway'],
  ['VHS Tracking Warp', 'Mandela Catalogue Funkin', 'itch.io', '📼', '#64748b', 'chromatic'],
  ['Candlelight Sanity Ring', 'Doors Funkin', 'itch.io', '🕯️', '#fbbf24', 'spotlight'],
  ['Rush Corridor Warning', 'Doors Funkin', 'itch.io', '💨', '#475569', 'flashPulse'],
  ['Seek Chase Speedlines', 'Doors Funkin', 'itch.io', '👁️', '#18181b', 'speedlines'],
  ['Heartbeat Locker Pulse', 'Doors Funkin', 'itch.io', '💓', '#ef4444', 'heartbeat'],
  ['Prism Beat Split', 'Muse Funk', 'itch.io', '🌈', '#ec4899', 'hueShift'],
  ['Neon Arcade Bloom', 'Hotline 024', 'GameBanana', '☎️', '#f472b6', 'chromatic'],
  ['Broadcast Channel Switch', 'Hotline 024', 'GameBanana', '📡', '#38bdf8', 'invertTint'],
  ['Hyperlink Blocked Spam', 'Seek Deltarune Mod', 'GameBanana', '🕶️', '#facc15', 'bounce'],
  ['BIG SHOT Soul Surge', 'Seek Deltarune Mod', 'GameBanana', '💛', '#fde047', 'zoomPulse'],
  ['World Revolving Carousel', 'VS Jevil', 'GameBanana', '🃏', '#a855f7', 'drunk'],
  ['Rude Buster Slash Flash', 'Deltarune Funkin', 'itch.io', '🪓', '#e879f9', 'flashPulse'],
  ['Flashlight Foxy Check', 'VS FNAF 2', 'Game Jolt', '🔦', '#fde68a', 'spotlight'],
  ['Music Box Wind Heal', 'VS FNAF 2', 'Game Jolt', '🎁', '#a78bfa', 'healPulse'],
  ['Springlock Tension Quake', 'VS Ourple Guy', 'GameBanana', '🐰', '#9333ea', 'quake'],
  ['Lore Reveal Camera Zoom', 'VS Ourple Guy', 'GameBanana', '📖', '#c084fc', 'zoomPulse'],
  ['Bite Jumpscare Pulse', 'VS Ourple Guy', 'GameBanana', '🦷', '#f43f5e', 'flashPulse'],
  ['Inkbrush Splash Tint', 'Okami Funk', 'itch.io', '🖌️', '#e2e8f0', 'invertTint'],
  ['Cassette Tape Wobble', 'Cassette Girl', 'GameBanana', '📼', '#38bdf8', 'wave'],
  ['Rainy Neon Reflection', 'VS Annie', 'GameBanana', '🥤', '#ef4444', 'hueShift'],
  ['THE LIQUID Surge', 'VS Annie', 'GameBanana', '🧪', '#22c55e', 'speedSurge'],
  ['Gravity Flip Ceiling', 'VS Void', 'GameBanana', '🪐', '#a855f7', 'tilt'],
  ['Singularity Pull Zoom', 'VS Void', 'GameBanana', '🕳️', '#6366f1', 'zoomPulse'],
  ['Starbreak Flash Combo', 'VS Void', 'GameBanana', '✨', '#e0e7ff', 'flashPulse'],
  ['Sniper Laser Lock', 'Hit Single Real', 'GameBanana', '🎯', '#ef4444', 'spotlight'],
  ['Silly Billy Mirror Shift', 'Hit Single Real', 'GameBanana', '🪞', '#60a5fa', 'mirrorShift'],
  ['Garn47 Chaos Bounce', 'Hit Single Real', 'GameBanana', '🟢', '#4ade80', 'bounce'],
  ['Subterfuge Heartbeat', 'Hit Single Real', 'GameBanana', '🫀', '#dc2626', 'heartbeat'],
  ['Trichael Storm Quake', 'Hit Single Real', 'GameBanana', '🌩️', '#93c5fd', 'quake'],

  // 121–150: Steam / Newgrounds Crossover & High-BPM Mods
  ['Portal Momentum Surge', 'Aperture Funk', 'Steam', '🔵', '#38bdf8', 'speedSurge'],
  ['Orange Portal Swap', 'Aperture Funk', 'Steam', '🟠', '#f97316', 'mirrorShift'],
  ['NecroDancer Beat Lock', 'Crypt Funkin', 'Steam', '🎵', '#fbbf24', 'bounce'],
  ['Celeste Feather Drift', 'Strawberry Funkin', 'Steam', '🪶', '#f43f5e', 'sway'],
  ['Badeline Dream Hue', 'Strawberry Funkin', 'Steam', '🔮', '#a855f7', 'hueShift'],
  ['Hollow Knight Soul Heal', 'Hallownest Funk', 'Steam', '🦋', '#e0f2fe', 'healPulse'],
  ['Radiance Light Flash', 'Hallownest Funk', 'Steam', '☀️', '#fde047', 'flashPulse'],
  ['Ultrakill Style Speedlines', 'ULTRAFUNK', 'Steam', '🤖', '#ef4444', 'speedlines'],
  ['Coin Ricochet Chromatic', 'ULTRAFUNK', 'Steam', '🪙', '#facc15', 'chromatic'],
  ['Just Shapes Pink Wave', 'JSAB Funkin', 'Steam', '🔺', '#ec4899', 'wave'],
  ['A Dance of Fire Orbit', 'ADOFAI Crossover', 'Steam', '🔥', '#fb7185', 'drunk'],
  ['Rhythm Doctor 7th Beat', 'One-Button Funk', 'Steam', '🩺', '#22c55e', 'heartbeat'],
  ['Pizza Time Escape Rush', 'Pizza Tower Funkin', 'Steam', '🍕', '#f97316', 'speedSurge'],
  ['Mach 4 Screen Shake', 'Pizza Tower Funkin', 'Steam', '🏃‍♂️', '#facc15', 'quake'],
  ['Unexpectancy Color Flip', 'Pizza Tower Funkin', 'Steam', '🤡', '#e879f9', 'invertTint'],
  ['Omori Red Hands Vignette', 'VS Omori', 'Steam', '🖐️', '#dc2626', 'vignette'],
  ['Headspace Pastel Hue', 'VS Omori', 'Steam', '🌸', '#c084fc', 'hueShift'],
  ['Isaac Brimstone Beam', 'Basement Funkin', 'Steam', '😭', '#ef4444', 'flashPulse'],
  ['Terraria Boss Roar Zoom', 'Terraria Funkin', 'Steam', '👁️', '#22c55e', 'zoomPulse'],
  ['Calamity Bullet Sway', 'Calamity Funk', 'Steam', '🐉', '#fb7185', 'sway'],
  ['Henry Stickmin Distract', 'VS Henry Stickmin', 'Newgrounds', '🕺', '#f8fafc', 'bounce'],
  ['Madness Auditor Halo', 'Accelerant Hank', 'Newgrounds', '🔥', '#dc2626', 'drainPulse'],
  ['Tricky Lever Bullet Dodge', 'Accelerant Hank', 'Newgrounds', '🔫', '#facc15', 'flashPulse'],
  ['Alien Hominid UFO Beam', 'Newgrounds Rumble', 'Newgrounds', '🛸', '#eab308', 'spotlight'],
  ['Castle Crashers Magic', 'Newgrounds Rumble', 'Newgrounds', '🛡️', '#38bdf8', 'chromatic'],
  ['Eddsworld Harpoon Shake', 'VS Online (Challeng-Edd)', 'Newgrounds', '⚓', '#22c55e', 'quake'],
  ['Uberkid Lane Rush', 'VS Online (Unloaded)', 'Newgrounds', '⚡', '#f97316', 'speedlines'],
  ['Tankman Ugh Beat Zoom', 'Week 7 / FNF Base', 'Newgrounds', '🪖', '#e2e8f0', 'zoomPulse'],
  ['Stress Sniper Tilt', 'Week 7 / FNF Base', 'Newgrounds', '🎖️', '#fbbf24', 'tilt'],
  ['Darnell Spraycan Blaze', 'Weekend 1 / FNF Base', 'Newgrounds', '🥫', '#fb923c', 'flashPulse'],

  // 151–180: Modern Fan Favorites, Anime & Extreme Packs
  ['Super Saiyan Aura Glow', 'Dragon Ball Funkin', 'GameBanana', '⚡', '#facc15', 'speedlines'],
  ['Domain Expansion Vignette', 'Jujutsu Funkin', 'GameBanana', '🤞', '#818cf8', 'vignette'],
  ['Hollow Purple Chromatic', 'Jujutsu Funkin', 'GameBanana', '🟣', '#a855f7', 'chromatic'],
  ['ZA WARUDO Invert Flash', 'JoJo Funkin', 'GameBanana', '⏱️', '#fde047', 'invertTint'],
  ['Star Platinum Rush Shake', 'JoJo Funkin', 'GameBanana', '👊', '#60a5fa', 'quake'],
  ['Gear 5 Rubber Bounce', 'One Piece Funkin', 'GameBanana', '☁️', '#f8fafc', 'bounce'],
  ['Persona All-Out Cut Tilt', 'Persona Funkin', 'GameBanana', '🎭', '#ef4444', 'tilt'],
  ['Miku Leek Rhythm Wave', 'VS Hatsune Miku', 'GameBanana', '🩵', '#22d3ee', 'wave'],
  ['Disappearance 240+ Surge', 'VS Hatsune Miku', 'GameBanana', '🎤', '#06b6d4', 'speedSurge'],
  ['Bob Run Eye Flicker', 'Literally Every FNF Mod', 'GameBanana', '👀', '#f8fafc', 'invertTint'],
  ['Onslaught Glitch Window', 'VS Bob', 'GameBanana', '🖥️', '#ef4444', 'quake'],
  ['Ron Cool Guy Bounce', 'VS Bob', 'GameBanana', '😎', '#facc15', 'bounce'],
  ['Little Man Meme Shrink', 'VS Bob', 'GameBanana', '🔬', '#cbd5e1', 'zoomPulse'],
  ['Nonsense Logic Warp', 'VS Nonsense', 'GameBanana', '🧢', '#60a5fa', 'drunk'],
  ['Shinto Pixel Wobble', 'Hypnos Lullaby', 'GameBanana', '🦊', '#fde047', 'wave'],
  ['Tails Doll Curse Glow', 'VS Sonic.EXE', 'GameBanana', '🧸', '#f97316', 'spotlight'],
  ['Twiddlefinger Finale Zoom', 'Max Design Pro Funkin', 'GameBanana', '🐔', '#fbbf24', 'heartbeat'],
  ['Aethos Split-Screen Shift', 'Jeffys Endless Aethos', 'GameBanana', '⚡', '#f43f5e', 'mirrorShift'],
  ['Pibby Corrupted Glitch', 'Pibby Apocalypse', 'GameBanana', '⬛', '#22d3ee', 'chromatic'],
  ['Finn Sword Slash Flash', 'Pibby Apocalypse', 'GameBanana', '🗡️', '#38bdf8', 'flashPulse'],
  ['Jake Elastic Sway', 'Pibby Apocalypse', 'GameBanana', '🐕', '#facc15', 'sway'],
  ['Skibidi Bass Quake', 'Meme Chaos Pack', 'itch.io', '🔊', '#a78bfa', 'quake'],
  ['Gorefield Lasagna Drain', 'VS Gorefield V2', 'GameBanana', '🐱', '#f97316', 'drainPulse'],
  ['Sansfield Cataclysm Hue', 'VS Gorefield V2', 'GameBanana', '🔥', '#38bdf8', 'hueShift'],
  ['Trollge Incident Fog', 'Blueballs Incident', 'GameBanana', '🌫️', '#94a3b8', 'ghostFade'],
  ['Starecrown Unblinking Zoom', 'VS Starecrown', 'GameBanana', '👑', '#e2e8f0', 'zoomPulse'],
  ['Lullaby MissingNo Glitch', 'Hypnos Lullaby', 'GameBanana', '👾', '#fb7185', 'chromatic'],
  ['D-Sides Neon Remap', 'FNF D-Sides', 'GameBanana', '🟣', '#c084fc', 'hueShift'],
  ['B-Sides Turbo Velocity', 'FNF B-Sides', 'GameBanana', '💿', '#f472b6', 'speedSurge'],
  ['Javier 5252-Digit Singularity', 'SoniBuild36 Your Mix', 'Game Jolt', '🌌', '#ff2a6d', 'chromatic'],
];

export const FNF_MOD_MECHANICS: readonly FnfModMechanic[] = RAW_MOD_MECHANICS.map(
  ([name, mod, platform, emoji, color, effect], idx) => ({
    id: idx + 1,
    name,
    mod,
    platform,
    emoji,
    color,
    effect,
  })
);

export const FNF_MOD_MECHANICS_COUNT = FNF_MOD_MECHANICS.length;

/**
 * Deterministically picks the active mechanic from the 180-mod roster at a given song timestamp.
 * Cycles rapidly so players see dozens of distinct mod mechanics during a single run without RNG jitter.
 */
export function pickModMechanicAtTime(songTimeMs: number, intervalMs = 950): FnfModMechanic {
  const safeInterval = Math.max(200, intervalMs);
  const safeTime = Math.max(0, Number.isFinite(songTimeMs) ? songTimeMs : 0);
  const idx = Math.floor(safeTime / safeInterval) % FNF_MOD_MECHANICS.length;
  return FNF_MOD_MECHANICS[idx];
}
