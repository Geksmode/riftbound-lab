# Combos rouges/vertes tires du texte des cartes : (moteurs) x (cartes qui en profitent). Tous les couples sont testes.
from lib import *
L=lambda s:[x.strip() for x in s.split(';')]
G={
'etourdir':("Back Off;Ki Burst;Rune Prison;Thwonk!;Solari Shieldbearer;Nami, Headstrong;Skyward Strike","Eclipse Herald;Leona, Zealot;Monch;Storm Raptor;Vex, Mocking;Solari Shrine"),
'defausse':("Chemtech Enforcer;Jinx, Demolitionist;Brazen Buccaneer;Get Excited!;Ruthless Strike;Scrapyard Champion;Zed, From the Shadows;Ekko, Revolutionary;Punching Poro;Square Up;Unlicensed Armory","Flame Chompers;Raging Soul"),
'defausse2':("Chemtech Enforcer;Jinx, Demolitionist;Scrapyard Champion","Shadow Assassin;Undying Legion;Immortal Phoenix;Vi, Destructive"),
'equipement':("Brutalizer;Doran's Shield;Hand Hammer;Recurve Bow;Serrated Dirk;Soul Sword;Pendulum Blade;Skyfall of Areion;Svellsongur;Blighted Battleaxe","Aphelios, Exalted;Armed Assailant;Jax, Unmatched;Rell, Magnetic;Riven, Shattered;Sentinel Adept;Azir, Ascendant;Ornn, Blacksmith;Angle Shot;Watchful Curator;Apprentice Smith"),
'poro':("Poro Herder;Friendship;Ivern, Nurturer","Ol' Poro;Pouty Poro;Stalwart Poro;Punching Poro;Affectionate Poro"),
'animaux':("Friendship;Ivern, Nurturer","Scorchclaw;Mosstomper;Mutated Mouser;Rengar, Pouncing;Frisky Hunter;Steel Paws;Iridescent Avian;Pakaa Protector"),
'grossort':("Scorched Earth;Disintegrate;Firestorm;Sky Splitter;Blind Fury;Square Up;Reinforce","Revna the Lorekeeper;Prepared Neophyte;Raging Firebrand"),
'degats':("Piercing Light;Incinerate;Consuming Curse;Scorched Earth;Falling Star;Hextech Ray;Smite;Monster Harpoon;Void Seeker;Dancing Grenade","Annie, Fiery;Ravenborn Tome;Immortal Phoenix;Morgana, Vindictive"),
'cher':("Sanctum Conservator;Forbidden Technique","Astral Heron;Dunebreaker;Eclipse Dragon;Vilemaw;Tasty Faefolk;Eclipse Herald"),
'cache':("Block;Back Off;Mischievous Marai;Pyke, Dockside Butcher;Lotus Trap;Sudden Storm;Stand United;Bushwhack;Resonating Strike;Emperor's Divide","Katarina, Reckless;Monster Harpoon"),
'peu de runes':("Coalesced Energy","Renekton, Rage Fueled;Baccai Sandspinner;Eclipse Dragon;Oasis Raider;Forsaken Baccai"),
'beaucoup de runes':("Life from Stone;Find Your Center;Party Favors;Tasty Faefolk;Seal of Focus;Seal of Rage;Honeyfruit","Master Yi, Meditative;Esteemed Hierophant;Tomb-Raider Barbara;Frostcoat Mother"),
'xp':("Herald of Spring;Mosstomper;Scorchclaw;Wuju Apprentice","Combat Experience;Skyward Strike;Honeyfruit;Master Yi, Unstoppable;Wuju Apprentice;Scorchclaw;Mosstomper"),
'renfort':("Iridescent Avian;Enthusiastic Promoter;Spirit's Refuge;Red Brambleback;Stand United;Poro Herder","Wizened Elder;Simian Ancestor;Spirit's Refuge;Stand United;Lee Sin, Ascetic"),
'empower':("Sanction","Frostcoat Mother;Nasus, Ascended;Steel Paws;Serene Ascetic;Shadow Fiend;Baccai Sandspinner;Mournful Witness;Akali, Deadly Weapon"),
'assaut':("Cleave;Blood Rush;Brawl;Vault Breaker;Perfect Execution;Square Up;Captain Farron;Lord Broadmane;Banner of Conquest","Lucian, Gunslinger;Sharkling;Tryndamere, Barbarian;Yeti Brawler;Twilight Reveler;Dune Surfer;Rengar, Pouncing;Eager Drakehound"),
'choisie':("Irelia, Fervent","Decree of Focus;En Garde;Combat Experience;Feral Strength;Upstage Comedy;Perfect Execution;Block;Blood Rush;Cleave;Twilight Reveler;Hunker Down;Heartening Soul;Arena Kingpin"),
'bouclier':("K'Sante, Dauntless;Taric, Protector;Caitlyn, Patrolling","Sunlit Guardian;Stalwart Poro;Block;Consult the Heavens;Mutated Mouser;Serene Ascetic;Stoic Ferryman"),
'mechas':("Rumble, Hotheaded;Incorrigible Construct","Antagonistic Apparatus;Dangerous Duo;Gem Jammer;Assembly Rig;Scrapyard Champion;Adaptatron"),
'deplacement':("Gem Jammer;Vault Breaker;Forgotten Signpost;Azir, Ascendant","Akali, Brash;Akali, Silent;Blade Twirler;Apprentice Smith;Pakaa Protector;Ribbon Dancer"),
'jetons':("Frisky Hunter;Desert's Call;Flurry of Feathers;Trevor Snoozebottom;Rally for War;Zed, From the Shadows","Lillia, Protector of Dreams;Captain Farron;Enthusiastic Promoter;Rage Amplifier"),
'legion':("Life from Stone;Runeblade Anvil;Combat Experience;Blood Rush;Seal of Rage;En Garde","Darius, Trifarian;Noxus Hopeful;Undying Legion;Battering Ram;Dangerous Duo;Sun Disc;Astral Heron"),
'conquete':("Red Brambleback","Adaptatron;Inviolus Vox;Tryndamere, Barbarian;Yeti Brawler;Vayne, Hunter;Rumble, Hotheaded"),
'reveler':("Void Hatchling","Apprentice Smith;Pakaa Protector;Double Trouble;Drakehound Packmaster;Reinforce;Akali, Brash"),
'hors main':("Runeblade Anvil;Akali, Brash;Endless Riches","Void Drone;Rek'Sai, Breacher"),
'deploy':("Command: Attack","Banner of Conquest;Blossoming Dreamroot;Hunting Blind;Detonation Amplifier"),
'mort':("Detonation Amplifier;Shimmering Swimmer;Whirling Twirligig","Tasty Faefolk;Lingering Animus;Towering Pairofant;Amateur Demolitionist"),
'attirer':("Hunting Blind;Charm;Tricksy Tentacles;Iascylla;Janna, Savior","Vilemaw;Caitlyn, Patrolling;Scorched Earth;Firestorm"),
'tenir':("Tianna Crownguard;Mageseeker Warden;Hunting Blind;Block","Ahri, Alluring;Shen, Scourge of Shadows;Trevor Snoozebottom;Dunebreaker;Guardian of the Passage;Ornn, Blacksmith"),
'seul':("Wielder of Water;Mask of Foresight","En Garde;Wielder of Water;Yasuo, Remorseful;Volibear, Furious;Mask of Foresight"),
'entre prete':("Magma Wurm;Bushwhack;Sun Disc;Firebrand Raider","Tryndamere, Barbarian;Volibear, Furious;Kadregrin the Infernal;Alpha Wildclaw;Yasuo, Remorseful"),
'retour':("Royal Entourage;Heartening Soul","Royal Entourage;Heartening Soul;Life from Stone;Meditation"),
'surprise':("Fresh Beans","Lord Broadmane;Inferna;Rengar, Pouncing;Janna, Savior;Grim Apothecary;Vilemaw"),
}
P={}
for k,(a,b) in G.items():
    for x in L(a):
        for y in L(b):
            if x!=y: P.setdefault(tuple(sorted((x,y))),k)
SOLO=[d['key'].rsplit(' x',1)[0] for d in json.load(open('c1.json')) if ' x' in d['key']]
bad=sorted({c for p in P for c in p}-set(SOLO)-set(BASE['main'])); assert not bad,bad
if __name__=='__main__':
    print(len(P),'couples',len({c for p in P for c in p}),'cartes concernees sur',len(SOLO)); print(collections.Counter(P.values()))
