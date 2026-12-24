// Every published 2014-rules subclass: its name, the book it's from, what it's like to play, and the
// names and levels of its features. The descriptions are ours. The full rules text belongs to the books,
// so it isn't here: only the twelve in the free SRD (marked srd) come with summaries of what features do.
export const SOURCES = {
  SRD: 'Free rules (SRD)', PH: 'Player’s Handbook', DM: 'Dungeon Master’s Guide', XG: 'Xanathar’s Guide to Everything', TC: 'Tasha’s Cauldron of Everything',
  SC: 'Sword Coast Adventurer’s Guide', WM: 'Explorer’s Guide to Wildemount', RL: 'Van Richten’s Guide to Ravenloft', FD: 'Fizban’s Treasury of Dragons',
  BG: 'Bigby Presents: Glory of the Giants', DL: 'Dragonlance: Shadow of the Dragon Queen',
};

// key | name | book | what it's like | level: features, features / level: ...
const DATA = {
  artificer: `
alchemist|Alchemist|TC|A potion brewer who heals friends and melts foes with bottled magic.|3:Experimental Elixir/5:Alchemical Savant/9:Restorative Reagents/15:Chemical Mastery
armorer|Armorer|TC|Wears a magic suit built for either brawling up front or sneaking in the back.|3:Arcane Armor, Armor Model/5:Extra Attack/9:Armor Modifications/15:Perfected Armor
artillerist|Artillerist|TC|Sets up magic cannons that burn, blast or shield.|3:Eldritch Cannon/5:Arcane Firearm/9:Explosive Cannon/15:Fortified Position
battle-smith|Battle Smith|TC|Fights beside a loyal metal guardian and patches both of them up.|3:Battle Ready, Steel Defender/5:Extra Attack/9:Arcane Jolt/15:Improved Defender`,
  barbarian: `
berserker|Path of the Berserker|SRD|Pure fury: more swings, less fear, and a price to pay afterwards.|3:Frenzy/6:Mindless Rage/10:Intimidating Presence/14:Retaliation
totem-warrior|Path of the Totem Warrior|PH|Borrows the gifts of an animal spirit such as bear, eagle or wolf.|3:Spirit Seeker, Totem Spirit/6:Aspect of the Beast/10:Spirit Walker/14:Totemic Attunement
ancestral-guardian|Path of the Ancestral Guardian|XG|Ghostly forebears shield your friends and pester your enemies.|3:Ancestral Protectors/6:Spirit Shield/10:Consult the Spirits/14:Vengeful Ancestors
storm-herald|Path of the Storm Herald|XG|Rages inside a swirl of desert heat, sea lightning or tundra frost.|3:Storm Aura/6:Storm Soul/10:Shielding Storm/14:Raging Storm
zealot|Path of the Zealot|XG|A god’s own brawler, very hard to keep dead.|3:Divine Fury, Warrior of the Gods/6:Fanatical Focus/10:Zealous Presence/14:Rage beyond Death
beast|Path of the Beast|TC|Sprouts claws, fangs or a tail when the rage comes on.|3:Form of the Beast/6:Bestial Soul/10:Infectious Fury/14:Call the Hunt
wild-magic|Path of Wild Magic|TC|Your anger spills out as random bursts of magic. Also called Wild Soul.|3:Magic Awareness, Wild Surge/6:Bolstering Magic/10:Unstable Backlash/14:Controlled Surge
battlerager|Path of the Battlerager|SC|A dwarf in spiked armor who is the weapon.|3:Battlerager Armor/6:Reckless Abandon/10:Battlerager Charge/14:Spiked Retribution
giant|Path of the Giant|BG|Grows huge while raging and hurls anything, or anyone, in reach.|3:Giant’s Power, Giant’s Havoc/6:Elemental Cleaver/10:Mighty Impel/14:Demiurgic Colossus`,
  bard: `
lore|College of Lore|SRD|Knows a bit of everything and takes the wind out of enemies with words.|3:Bonus Proficiencies, Cutting Words/6:Additional Magical Secrets/14:Peerless Skill
valor|College of Valor|PH|Sings of heroes from the thick of the fight.|3:Bonus Proficiencies, Combat Inspiration/6:Extra Attack/14:Battle Magic
creation|College of Creation|TC|Makes notes into real things and gets the furniture dancing.|3:Mote of Potential, Performance of Creation/6:Animating Performance/14:Creative Crescendo
glamour|College of Glamour|XG|Feywild charm that lifts allies and leaves crowds spellbound.|3:Mantle of Inspiration, Enthralling Performance/6:Mantle of Majesty/14:Unbreakable Majesty
swords|College of Swords|XG|A blade dancer whose tricks cut for real.|3:Bonus Proficiencies, Fighting Style, Blade Flourish/6:Extra Attack/14:Master’s Flourish
whispers|College of Whispers|XG|A charming guest with a knife and everyone’s secrets.|3:Psychic Blades, Words of Terror/6:Mantle of Whispers/14:Shadow Lore
eloquence|College of Eloquence|TC|Never lost for words, and the words always land.|3:Silver Tongue, Unsettling Words/6:Unfailing Inspiration, Universal Speech/14:Infectious Inspiration
spirits|College of Spirits|RL|Lets the dead tell their stories, with surprising results.|3:Guiding Whispers, Spiritual Focus, Tales from Beyond/6:Spirit Session/14:Mystical Connection`,
  cleric: `
knowledge|Knowledge Domain|PH|Serves learning itself, and can read minds and the past.|1:Blessings of Knowledge/2:Knowledge of the Ages/6:Read Thoughts/8:Potent Spellcasting/17:Visions of the Past
life|Life Domain|SRD|The best healer at the table, in heavy armor.|1:Bonus Proficiency, Disciple of Life/2:Preserve Life/6:Blessed Healer/8:Divine Strike/17:Supreme Healing
light|Light Domain|PH|Burns back the dark with fire and dazzling flares.|1:Bonus Cantrip, Warding Flare/2:Radiance of the Dawn/6:Improved Flare/8:Potent Spellcasting/17:Corona of Light
nature|Nature Domain|PH|A priest of the wild, half druid and fully armored.|1:Acolyte of Nature, Bonus Proficiency/2:Charm Animals and Plants/6:Dampen Elements/8:Divine Strike/17:Master of Nature
tempest|Tempest Domain|PH|Thunder, lightning and a warhammer.|1:Bonus Proficiencies, Wrath of the Storm/2:Destructive Wrath/6:Thunderbolt Strike/8:Divine Strike/17:Stormborn
trickery|Trickery Domain|PH|A holy prankster with a double and a knack for hiding.|1:Blessing of the Trickster/2:Invoke Duplicity/6:Cloak of Shadows/8:Divine Strike/17:Improved Duplicity
war|War Domain|PH|Prays with a sword and almost never misses when it matters.|1:Bonus Proficiencies, War Priest/2:Guided Strike/6:War God’s Blessing/8:Divine Strike/17:Avatar of Battle
death|Death Domain|DM|Serves endings, with necrotic power few can shrug off.|1:Bonus Proficiency, Reaper/2:Touch of Death/6:Inescapable Destruction/8:Divine Strike/17:Improved Reaper
twilight|Twilight Domain|TC|Guards the hour between day and night, and everyone in it.|1:Bonus Proficiencies, Eyes of Night, Vigilant Blessing/2:Twilight Sanctuary/6:Steps of Night/8:Divine Strike/17:Twilight Shroud
order|Order Domain|TC|Gives commands that allies act on and enemies obey.|1:Bonus Proficiencies, Voice of Authority/2:Order’s Demand/6:Embodiment of the Law/8:Divine Strike/17:Order’s Wrath
forge|Forge Domain|XG|A holy smith: tough, fireproof and great with gear.|1:Bonus Proficiencies, Blessing of the Forge/2:Artisan’s Blessing/6:Soul of the Forge/8:Divine Strike/17:Saint of Forge and Fire
grave|Grave Domain|XG|Holds the line between life and death, and points out weak spots.|1:Circle of Mortality, Eyes of the Grave/2:Path to the Grave/6:Sentinel at Death’s Door/8:Potent Spellcasting/17:Keeper of Souls
peace|Peace Domain|TC|Ties the party together so everyone does better.|1:Implement of Peace, Emboldening Bond/2:Balm of Peace/6:Protective Bond/8:Potent Spellcasting/17:Expansive Bond
arcana|Arcana Domain|SC|Worships magic itself and borrows from wizards.|1:Arcane Initiate/2:Arcane Abjuration/6:Spell Breaker/8:Potent Spellcasting/17:Arcane Mastery`,
  druid: `
land|Circle of the Land|SRD|A spell-slinging druid shaped by one kind of terrain.|2:Bonus Cantrip, Natural Recovery/3:Circle Spells/6:Land’s Stride/10:Nature’s Ward/14:Nature’s Sanctuary
moon|Circle of the Moon|PH|Wades into battle as a bear, and later as living elements.|2:Combat Wild Shape, Circle Forms/6:Primal Strike/10:Elemental Wild Shape/14:Thousand Forms
dreams|Circle of Dreams|XG|A gentle Feywild healer with secret paths.|2:Balm of the Summer Court/6:Hearth of Moonlight and Shadow/10:Hidden Paths/14:Walker in Dreams
shepherd|Circle of the Shepherd|XG|Calls animals and spirits, and looks after them all.|2:Speech of the Woods, Spirit Totem/6:Mighty Summoner/10:Guardian Spirit/14:Faithful Summons
spores|Circle of Spores|TC|Finds beauty in rot, and company in the reanimated.|2:Halo of Spores, Symbiotic Entity/6:Fungal Infestation/10:Spreading Spores/14:Fungal Body
stars|Circle of Stars|TC|Reads the sky and wears a constellation.|2:Star Map, Starry Form/6:Cosmic Omen/10:Twinkling Constellations/14:Full of Stars
wildfire|Circle of Wildfire|TC|Burns away the old so the new can grow, with a fire spirit to help.|2:Summon Wildfire Spirit/6:Enhanced Bond/10:Cauterizing Flames/14:Blazing Revival`,
  fighter: `
champion|Champion|SRD|Simple and deadly: more critical hits and a body that won’t quit.|3:Improved Critical/7:Remarkable Athlete/10:Additional Fighting Style/15:Superior Critical/18:Survivor
battle-master|Battle Master|PH|A thinking fighter with trips, feints and orders to give.|3:Combat Superiority, Student of War/7:Know Your Enemy/10:Improved Combat Superiority/15:Relentless
eldritch-knight|Eldritch Knight|PH|Sword in one hand, wizard’s spells in the other.|3:Spellcasting, Weapon Bond/7:War Magic/10:Eldritch Strike/15:Arcane Charge/18:Improved War Magic
arcane-archer|Arcane Archer|XG|Looses arrows that burst, bend and beguile.|3:Arcane Archer Lore, Arcane Shot/7:Curving Shot, Magic Arrow/15:Ever-Ready Shot
cavalier|Cavalier|XG|Holds the line, on horseback or off it.|3:Bonus Proficiency, Born to the Saddle, Unwavering Mark/7:Warding Maneuver/10:Hold the Line/15:Ferocious Charger/18:Vigilant Defender
samurai|Samurai|XG|Iron will, courtly manners and a storm of strikes.|3:Bonus Proficiency, Fighting Spirit/7:Elegant Courtier/10:Tireless Spirit/15:Rapid Strike/18:Strength before Death
psi-warrior|Psi Warrior|TC|Backs every blow with the power of the mind.|3:Psionic Power/7:Telekinetic Adept/10:Guarded Mind/15:Bulwark of Force/18:Telekinetic Master
rune-knight|Rune Knight|TC|Carves giants’ runes into gear, then grows to match.|3:Bonus Proficiencies, Rune Carver, Giant’s Might/7:Runic Shield/10:Great Stature/15:Master of Runes/18:Runic Juggernaut
echo-knight|Echo Knight|WM|Fights alongside a shadow of another self. Also called Echo Fighter.|3:Manifest Echo, Unleash Incarnation/7:Echo Avatar/10:Shadow Martyr/15:Reclaim Potential/18:Legion of One
purple-dragon-knight|Purple Dragon Knight|SC|A banner-bearer whose courage is catching. Also called Banneret.|3:Rallying Cry/7:Royal Envoy/10:Inspiring Surge/15:Bulwark`,
  monk: `
open-hand|Way of the Open Hand|SRD|The master of bare-handed fighting: push, topple and stun.|3:Open Hand Technique/6:Wholeness of Body/11:Tranquility/17:Quivering Palm
shadow|Way of Shadow|PH|A ninja who steps from one patch of dark to another.|3:Shadow Arts/6:Shadow Step/11:Cloak of Shadows/17:Opportunist
four-elements|Way of the Four Elements|PH|Shapes fire, water, wind and stone with ki.|3:Disciple of the Elements/6:Extra discipline/11:Extra discipline/17:Extra discipline
mercy|Way of Mercy|TC|A masked healer whose hands can mend or harm.|3:Implements of Mercy, Hand of Healing, Hand of Harm/6:Physician’s Touch/11:Flurry of Healing and Harm/17:Hand of Ultimate Mercy
astral-self|Way of the Astral Self|TC|Your spirit steps out and throws its own punches.|3:Arms of the Astral Self/6:Visage of the Astral Self/11:Body of the Astral Self/17:Awakened Astral Self
drunken-master|Way of the Drunken Master|XG|Sways, stumbles and somehow always hits.|3:Bonus Proficiencies, Drunken Technique/6:Tipsy Sway/11:Drunkard’s Luck/17:Intoxicated Frenzy
kensei|Way of the Kensei|XG|Trains with one weapon until it’s part of the arm.|3:Path of the Kensei/6:One with the Blade/11:Sharpen the Blade/17:Unerring Accuracy
sun-soul|Way of the Sun Soul|XG|Throws bolts of inner light.|3:Radiant Sun Bolt/6:Searing Arc Strike/11:Searing Sunburst/17:Sun Shield
long-death|Way of the Long Death|SC|Studies dying so closely it’s hard to make them do it.|3:Touch of Death/6:Hour of Reaping/11:Mastery of Death/17:Touch of the Long Death
ascendant-dragon|Way of the Ascendant Dragon|FD|Fights like a dragon, breath and wings included.|3:Draconic Disciple, Breath of the Dragon/6:Wings Unfurled/11:Aspect of the Wyrm/17:Ascendant Aspect`,
  paladin: `
devotion|Oath of Devotion|SRD|The knight in shining armor: honest, brave and glowing.|3:Sacred Weapon, Turn the Unholy/7:Aura of Devotion/15:Purity of Spirit/20:Holy Nimbus
ancients|Oath of the Ancients|PH|Defends joy, beauty and green growing things.|3:Nature’s Wrath, Turn the Faithless/7:Aura of Warding/15:Undying Sentinel/20:Elder Champion
vengeance|Oath of Vengeance|PH|Picks one wrongdoer and does not let go.|3:Abjure Enemy, Vow of Enmity/7:Relentless Avenger/15:Soul of Vengeance/20:Avenging Angel
oathbreaker|Oathbreaker|DM|Broke a sacred promise for dark power.|3:Control Undead, Dreadful Aspect/7:Aura of Hate/15:Supernatural Resistance/20:Dread Lord
conquest|Oath of Conquest|XG|Rules by fear and an iron fist.|3:Conquering Presence, Guided Strike/7:Aura of Conquest/15:Scornful Rebuke/20:Invincible Conqueror
redemption|Oath of Redemption|XG|Talks first, and takes the hit for others when talking fails.|3:Emissary of Peace, Rebuke the Violent/7:Aura of the Guardian/15:Protective Spirit/20:Emissary of Redemption
glory|Oath of Glory|TC|An athlete-hero building a legend.|3:Peerless Athlete, Inspiring Smite/7:Aura of Alacrity/15:Glorious Defense/20:Living Legend
watchers|Oath of the Watchers|TC|Stands guard against things from other worlds.|3:Watcher’s Will, Abjure the Extraplanar/7:Aura of the Sentinel/15:Vigilant Rebuke/20:Mortal Bulwark
crown|Oath of the Crown|SC|Sworn to a realm and its people before all else.|3:Champion Challenge, Turn the Tide/7:Divine Allegiance/15:Unyielding Spirit/20:Exalted Champion`,
  ranger: `
hunter|Hunter|SRD|Picks a fighting style for hordes, giants or whatever comes.|3:Hunter’s Prey/7:Defensive Tactics/11:Multiattack/15:Superior Hunter’s Defense
beast-master|Beast Master|PH|Never hunts alone: an animal partner fights alongside.|3:Ranger’s Companion/7:Exceptional Training/11:Bestial Fury/15:Share Spells
fey-wanderer|Fey Wanderer|TC|Touched by the Feywild, as charming as they are dangerous.|3:Dreadful Strikes, Otherworldly Glamour/7:Beguiling Twist/11:Fey Reinforcements/15:Misty Wanderer
swarmkeeper|Swarmkeeper|TC|Travels in a cloud of small helpful creatures.|3:Gathered Swarm/7:Writhing Tide/11:Mighty Swarm/15:Swarming Dispersal
gloom-stalker|Gloom Stalker|XG|First to strike, and nearly invisible in the dark.|3:Dread Ambusher, Umbral Sight/7:Iron Mind/11:Stalker’s Flurry/15:Shadowy Dodge
horizon-walker|Horizon Walker|XG|Guards the doors between worlds and blinks through battle.|3:Detect Portal, Planar Warrior/7:Ethereal Step/11:Distant Strike/15:Spectral Defense
monster-slayer|Monster Slayer|XG|Studies one powerful foe, then takes it apart.|3:Hunter’s Sense, Slayer’s Prey/7:Supernatural Defense/11:Magic-User’s Nemesis/15:Slayer’s Counter
drakewarden|Drakewarden|FD|Raises a small dragon that grows into a mount.|3:Draconic Gift, Drake Companion/7:Bond of Fang and Scale/11:Drake’s Breath/15:Perfected Bond`,
  rogue: `
thief|Thief|SRD|Quick hands, quick climbs, and good with any gadget.|3:Fast Hands, Second-Story Work/9:Supreme Sneak/13:Use Magic Device/17:Thief’s Reflexes
assassin|Assassin|PH|Disguises, poison and a devastating first blow.|3:Bonus Proficiencies, Assassinate/9:Infiltration Expertise/13:Impostor/17:Death Strike
arcane-trickster|Arcane Trickster|PH|Picks pockets with an invisible magic hand.|3:Spellcasting, Mage Hand Legerdemain/9:Magical Ambush/13:Versatile Trickster/17:Spell Thief
inquisitive|Inquisitive|XG|A detective who spots the lie, then the weak point.|3:Ear for Deceit, Eye for Detail, Insightful Fighting/9:Steady Eye/13:Unerring Eye/17:Eye for Weakness
mastermind|Mastermind|XG|Runs the plan and helps allies from across the room.|3:Master of Intrigue, Master of Tactics/9:Insightful Manipulator/13:Misdirection/17:Soul of Deceit
scout|Scout|XG|Fast, outdoorsy and never where you just swung.|3:Skirmisher, Survivalist/9:Superior Mobility/13:Ambush Master/17:Sudden Strike
swashbuckler|Swashbuckler|XG|Duels with style and dances away unhurt.|3:Fancy Footwork, Rakish Audacity/9:Panache/13:Elegant Maneuver/17:Master Duelist
phantom|Phantom|TC|Keeps company with the dead and borrows what they knew.|3:Whispers of the Dead, Wails from the Grave/9:Tokens of the Departed/13:Ghost Walk/17:Death’s Friend
soulknife|Soulknife|TC|Makes blades out of thought, so there’s nothing to find.|3:Psionic Power, Psychic Blades/9:Soul Blades/13:Psychic Veil/17:Rend Mind`,
  sorcerer: `
draconic|Draconic Bloodline|SRD|Dragon blood gives you scales, elemental force and, one day, wings.|1:Dragon Ancestor, Draconic Resilience/6:Elemental Affinity/14:Dragon Wings/18:Draconic Presence
wild-magic|Wild Magic|PH|Chaos in a robe. Anything could happen when you cast.|1:Wild Magic Surge, Tides of Chaos/6:Bend Luck/14:Controlled Chaos/18:Spell Bombardment
aberrant-mind|Aberrant Mind|TC|Something alien touched your mind and left powers behind.|1:Psionic Spells, Telepathic Speech/6:Psionic Sorcery, Psychic Defenses/14:Revelation in Flesh/18:Warping Implosion
clockwork-soul|Clockwork Soul|TC|Powered by perfect order, and able to cancel out luck.|1:Clockwork Magic, Restore Balance/6:Bastion of Law/14:Trance of Order/18:Clockwork Cavalcade
divine-soul|Divine Soul|XG|Holy magic by birth, with cleric spells to choose from.|1:Divine Magic, Favored by the Gods/6:Empowered Healing/14:Otherworldly Wings/18:Unearthly Recovery
shadow-magic|Shadow Magic|XG|Sees in the dark, sends hounds, and refuses to fall.|1:Eyes of the Dark, Strength of the Grave/6:Hound of Ill Omen/14:Shadow Walk/18:Umbral Form
storm-sorcery|Storm Sorcery|XG|Rides the wind and strikes like weather.|1:Wind Speaker, Tempestuous Magic/6:Heart of the Storm, Storm Guide/14:Storm’s Fury/18:Wind Soul
lunar|Lunar Sorcery|DL|Changes spells with the phases of the moon.|1:Lunar Embodiment, Moon Fire/6:Lunar Boons, Waxing and Waning/14:Lunar Empowerment/18:Lunar Phenomenon`,
  warlock: `
fiend|The Fiend|SRD|A deal with a devil or demon: fire, luck and stolen vigor.|1:Dark One’s Blessing/6:Dark One’s Own Luck/10:Fiendish Resilience/14:Hurl Through Hell
archfey|The Archfey|PH|A lord of the Feywild lends you charm, tricks and quick exits.|1:Fey Presence/6:Misty Escape/10:Beguiling Defenses/14:Dark Delirium
great-old-one|The Great Old One|PH|Something vast and strange whispers, and you can whisper too.|1:Awakened Mind/6:Entropic Ward/10:Thought Shield/14:Create Thrall
celestial|The Celestial|XG|A patron of light makes you a healer with teeth.|1:Bonus Cantrips, Healing Light/6:Radiant Soul/10:Celestial Resilience/14:Searing Vengeance
undying|The Undying|SC|Your patron cheated death and is teaching you how.|1:Among the Dead/6:Defy Death/10:Undying Nature/14:Indestructible Life
hexblade|The Hexblade|XG|Bound to a shadowy weapon, and cursed foes fall to it.|1:Hexblade’s Curse, Hex Warrior/6:Accursed Specter/10:Armor of Hexes/14:Master of Hexes
fathomless|The Fathomless|TC|The deep ocean answers with cold tentacles.|1:Gift of the Sea, Tentacle of the Deeps/6:Guardian Coil, Oceanic Soul/10:Grasping Tentacles/14:Fathomless Plunge
genie|The Genie|TC|A noble genie gives you a vessel to nap in and an element to throw.|1:Genie’s Vessel/6:Elemental Gift/10:Sanctuary Vessel/14:Limited Wish
undead|The Undead|RL|A deathless patron lets you put on a terrible face.|1:Form of Dread/6:Grave Touched/10:Necrotic Husk/14:Spirit Projection`,
  wizard: `
evocation|School of Evocation|SRD|Big explosions that politely miss your friends.|2:Evocation Savant, Sculpt Spells/6:Potent Cantrip/10:Empowered Evocation/14:Overchannel
abjuration|School of Abjuration|PH|Wards, shields and undoing other people’s magic.|2:Abjuration Savant, Arcane Ward/6:Projected Ward/10:Improved Abjuration/14:Spell Resistance
conjuration|School of Conjuration|PH|Makes things and creatures appear, and swaps places at will.|2:Conjuration Savant, Minor Conjuration/6:Benign Transposition/10:Focused Conjuration/14:Durable Summons
divination|School of Divination|PH|Sees dice rolls before they happen.|2:Divination Savant, Portent/6:Expert Divination/10:The Third Eye/14:Greater Portent
enchantment|School of Enchantment|PH|Turns heads, minds and sometimes swords.|2:Enchantment Savant, Hypnotic Gaze/6:Instinctive Charm/10:Split Enchantment/14:Alter Memories
illusion|School of Illusion|PH|Makes the unreal convincing, then briefly real.|2:Illusion Savant, Improved Minor Illusion/6:Malleable Illusions/10:Illusory Self/14:Illusory Reality
necromancy|School of Necromancy|PH|Works with life, death and a small crowd of skeletons.|2:Necromancy Savant, Grim Harvest/6:Undead Thralls/10:Inured to Undeath/14:Command Undead
transmutation|School of Transmutation|PH|Changes one thing into another, including you.|2:Transmutation Savant, Minor Alchemy/6:Transmuter’s Stone/10:Shapechanger/14:Master Transmuter
graviturgy|School of Graviturgy|WM|Pulls, crushes and floats things by bending gravity.|2:Adjust Density/6:Gravity Well/10:Violent Attraction/14:Event Horizon
chronurgy|School of Chronurgy|WM|Rewinds moments and freezes foes in time.|2:Chronal Shift, Temporal Awareness/6:Momentary Stasis/10:Arcane Abeyance/14:Convergent Future
war-magic|War Magic|XG|A battlefield caster who is hard to hurt and quick to act.|2:Arcane Deflection, Tactical Wit/6:Power Surge/10:Durable Magic/14:Deflecting Shroud
bladesinging|Bladesinging|TC|Elven swordplay, dance and spells in one.|2:Training in War and Song, Bladesong/6:Extra Attack/10:Song of Defense/14:Song of Victory
scribes|Order of Scribes|TC|A spellbook that wakes up and helps.|2:Wizardly Quill, Awakened Spellbook/6:Manifest Mind/10:Master Scrivener/14:One with the Word`,
};

// what the free-rules (SRD 5.1) subclass features do, in our own words
const SRD_TEXT = {
  'berserker:Frenzy': 'While raging, make one melee attack as a bonus action each turn; exhaustion after.',
  'berserker:Mindless Rage': 'You can’t be charmed or frightened while raging.',
  'berserker:Intimidating Presence': 'Use your action to frighten a creature (Wis save).',
  'berserker:Retaliation': 'Hit back with your reaction when a creature within 5 ft hurts you.',
  'lore:Bonus Proficiencies': 'Three more skills of your choice.',
  'lore:Cutting Words': 'Spend Inspiration to subtract the die from an enemy’s roll.',
  'lore:Additional Magical Secrets': 'Learn two spells from any class.',
  'lore:Peerless Skill': 'Spend Inspiration on your own ability checks.',
  'life:Bonus Proficiency': 'Heavy armor.',
  'life:Disciple of Life': 'Healing spells restore extra hit points (2 + spell level).',
  'life:Preserve Life': 'Channel Divinity to heal several creatures at once.',
  'life:Blessed Healer': 'Healing others heals you a little too.',
  'life:Divine Strike': 'Once a turn a weapon hit deals 1d8 extra radiant damage (2d8 at level 14).',
  'life:Supreme Healing': 'Healing dice always count as their highest number.',
  'land:Bonus Cantrip': 'One more druid cantrip.',
  'land:Natural Recovery': 'Regain some spell slots on a short rest, once a day.',
  'land:Circle Spells': 'Extra spells always prepared, set by your chosen land.',
  'land:Land’s Stride': 'Natural difficult terrain and plants don’t slow you.',
  'land:Nature’s Ward': 'Immune to poison and disease; elementals and fey can’t charm or frighten you.',
  'land:Nature’s Sanctuary': 'Beasts and plants must save before they attack you.',
  'champion:Improved Critical': 'Critical hits on 19 or 20.',
  'champion:Remarkable Athlete': 'Half proficiency on Str, Dex and Con checks you lack; longer running jumps.',
  'champion:Additional Fighting Style': 'Pick a second fighting style.',
  'champion:Superior Critical': 'Critical hits on 18, 19 or 20.',
  'champion:Survivor': 'Below half hit points, heal 5 + Con modifier at the start of each turn.',
  'open-hand:Open Hand Technique': 'Flurry of Blows hits can knock down, push 15 ft or stop reactions.',
  'open-hand:Wholeness of Body': 'Heal yourself for three times your monk level, once per long rest.',
  'open-hand:Tranquility': 'Start the day under a sanctuary effect until you attack.',
  'open-hand:Quivering Palm': 'Plant vibrations with a hit and end them later for a deadly Con save.',
  'devotion:Sacred Weapon': 'Channel Divinity: add your Charisma modifier to attack rolls for a minute.',
  'devotion:Turn the Unholy': 'Channel Divinity: fiends and undead must flee.',
  'devotion:Aura of Devotion': 'You and nearby allies can’t be charmed.',
  'devotion:Purity of Spirit': 'Always protected from evil and good.',
  'devotion:Holy Nimbus': 'Blaze with sunlight that burns nearby enemies for a minute.',
  'hunter:Hunter’s Prey': 'Pick one: extra damage to wounded foes, a strike at big foes, or a second target nearby.',
  'hunter:Defensive Tactics': 'Pick one defense, such as better AC against repeated attacks.',
  'hunter:Multiattack': 'Hit everyone near you, or everyone in a small area with arrows.',
  'hunter:Superior Hunter’s Defense': 'Pick one: evasion, redirecting a miss, or halving an attack.',
  'thief:Fast Hands': 'Use objects and tools as a bonus action.',
  'thief:Second-Story Work': 'Climb at full speed and jump farther.',
  'thief:Supreme Sneak': 'Advantage on Stealth if you move at half speed or less.',
  'thief:Use Magic Device': 'Ignore class, race and level limits on magic items.',
  'thief:Thief’s Reflexes': 'Take two turns in the first round of combat.',
  'draconic:Dragon Ancestor': 'Choose a dragon; speak Draconic and get along with dragons.',
  'draconic:Draconic Resilience': '+1 hp per level, and AC 13 + Dex without armor.',
  'draconic:Elemental Affinity': 'Add Charisma to spells of your dragon’s damage type.',
  'draconic:Dragon Wings': 'Grow wings and fly at your walking speed.',
  'draconic:Draconic Presence': 'Spend sorcery points to awe or frighten those around you.',
  'fiend:Dark One’s Blessing': 'Temporary hit points when you drop a foe.',
  'fiend:Dark One’s Own Luck': 'Add 1d10 to a check or save, once per rest.',
  'fiend:Fiendish Resilience': 'Choose a damage type to resist after each rest.',
  'fiend:Hurl Through Hell': 'Send a creature you hit on a one-round trip for 10d10 psychic damage.',
  'evocation:Evocation Savant': 'Copy evocation spells for half the time and gold.',
  'evocation:Sculpt Spells': 'Protect allies from your evocation spells.',
  'evocation:Potent Cantrip': 'Half damage even when a target saves against your cantrip.',
  'evocation:Empowered Evocation': 'Add your Intelligence modifier to one evocation damage roll.',
  'evocation:Overchannel': 'Deal maximum damage with a low-level spell; doing it again hurts.',
};

/** { fighter: [{ key, name, source, srd, text, features: [[level, name, summary]] }] } */
export const SUBCLASSES = Object.fromEntries(Object.entries(DATA).map(([cls, block]) => [cls, block.trim().split('\n').map((line) => {
  const [key, name, source, text, feats] = line.split('|');
  return {
    key, name, source, srd: source === 'SRD', text,
    features: feats.split('/').flatMap((part) => {
      const at = part.indexOf(':');
      return part.slice(at + 1).split(', ').map((f) => [Number(part.slice(0, at)), f, SRD_TEXT[`${key}:${f}`] || '']);
    }),
  };
})]));

/** The free-rules subclass comes first where there is one: it's the suggested pick. */
export const defaultSubclass = (cls) => (SUBCLASSES[cls] || []).find((s) => s.srd) || SUBCLASSES[cls]?.[0] || null;
export const findSubclass = (cls, key) => (SUBCLASSES[cls] || []).find((s) => s.key === key) || null;
/** Where to read the full rules online: the wiki page for the class. */
export const wikiUrl = (cls) => `https://dnd5e.wikidot.com/${cls}`;
