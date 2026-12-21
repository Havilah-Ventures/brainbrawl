# B7 content audit

**Date:** 2026-12-21. **Scope:** all 1,294 live questions, read in full with their four options against the eight rules of [ADR-0026](../adr/0026-content-standard.md). **Why:** in Playtest 1, players called the wrong answers too easy ("Automatic internet" for AI), and Easy mode gave both players 9 out of 10 ([phase-a.md](phase-a.md), B7).

## What changed

| | Questions |
|---|---|
| Wrong answers replaced: jokes, made-up names or options nobody would pick | 43 |
| Giveaways removed: the question named its answer, or the answer was much longer than the rest | 16 |
| Retired as repeats or giveaways (kept in the bank, never served) | 21 |
| Difficulty relabelled (24 Medium to Hard, 9 Medium to Easy, 6 Easy to Medium) | 39 |
| Style: "the United States" and "the Netherlands" capitalised like every other option | 4 |
| **Total** | **123** |

The live bank goes from 1,294 to **1,273** questions. Retired questions stay in the files with `"status": "retired"`, so past games can still be replayed.

Every fix keeps the same correct answer. Where the answer's wording was shortened to stop it standing out (16 questions), the meaning is unchanged; the change tables below show the before and after.

## How it was checked

1. **Read in full.** Every live question, with all four options, category by category, Easy first. Each one was checked for:
   - plausible wrong answers (rule 3);
   - one clear answer (rule 4);
   - family safety and respect (rules 6 and 7);
   - a fair difficulty label.
2. **Repeats.** Each correct answer was compared with every other in the bank. Two questions on the same fact (two on the tango's birthplace, two on Studio Ghibli) could come up in one game. The weaker of each pair was retired.
3. **Giveaways by length.** Questions whose answer was much longer than every wrong option were listed and reread.
4. **Answer positions (rule 8).** Three files were outside the 20–30% band: Civics (D 31%), Faith & Beliefs (C 32%) and History (C 34%, D 19%). 21 questions had two of their options swapped, with no words changed. `pnpm seed:build` now fails if any category goes outside the band.

## Answer positions, after

Share of live questions whose answer is A / B / C / D (%). Players never see this order, because every game shuffles the options, but ADR-0026 asks the bank to be balanced too.

| Category | Live | A / B / C / D |
|---|---|---|
| Civics | 90 | 27 / 23 / 22 / 28 |
| Faith & Beliefs | 93 | 25 / 24 / 28 / 24 |
| Fun & Weird | 115 | 28 / 23 / 23 / 25 |
| General Knowledge | 132 | 26 / 24 / 25 / 25 |
| Geography | 129 | 26 / 26 / 24 / 24 |
| History | 124 | 24 / 24 / 27 / 24 |
| Movies & TV | 122 | 28 / 25 / 22 / 25 |
| Music | 126 | 26 / 23 / 28 / 23 |
| Science | 125 | 23 / 26 / 22 / 28 |
| Sports | 129 | 26 / 23 / 27 / 24 |
| Tech | 88 | 27 / 27 / 23 / 23 |

## Difficulty, after

Live questions by label: Easy / Medium / Hard.

| Category | Easy | Medium | Hard |
|---|---|---|---|
| Civics | 8 | 77 | 5 |
| Faith & Beliefs | 14 | 71 | 8 |
| Fun & Weird | 7 | 92 | 16 |
| General Knowledge | 47 | 73 | 12 |
| Geography | 27 | 91 | 11 |
| History | 19 | 97 | 8 |
| Movies & TV | 31 | 83 | 8 |
| Music | 16 | 101 | 9 |
| Science | 27 | 84 | 14 |
| Sports | 31 | 87 | 11 |
| Tech | 12 | 68 | 8 |

**Still thin.** A game set to Hard draws Hard questions first, then fills with Medium (`packages/game-engine/src/plan.ts`). With 5 to 8 Hard questions in Civics, Faith, History, Movies & TV and Tech, a 20-question Hard game in one of those categories is still mostly Medium. Labels here are careful human judgements. The real calibration comes in Phase B from measured answer rates ([ADR-0025](../adr/0025-answer-stats-and-analytics.md)): a question most players get right is Easy, whatever its label says.

## Left for later

- **New Hard questions** for Civics, Faith, History, Movies & TV and Tech. Each new question needs a verified source and quote, so they go in a content PR of their own.
- **Facts that change** (rule 1). There's no `volatile` field in the schema yet. These live questions should get a review-by date once the field lands:
  - gk-0062, UN membership (193);
  - geo-0117, the most populous country;
  - cv-0076, the newest country;
  - cv-0103, G20 membership;
  - sp-0054, most Africa Cup of Nations wins;
  - sp-0075, most Ballon d'Or awards;
  - sp-0095, most Rugby World Cup wins;
  - sp-0107, most FIFA World Cup wins;
  - mu-0008, the best-selling album;
  - fw-0062, the biggest cocoa grower;
  - fw-0077, the most-visited museum;
  - fw-0103, the biggest coffee grower;
  - tv-0062, the Oscar record.
- **Deeper facts** (rule 5) are required only for Daily questions, so they come with the Daily in Phase B.
- **Second-person review** (ADR-0026, enforcement): the owner reviews this PR's changes before they go live.

## Every change

### General Knowledge (13)

| Ref | Change | Why |
|---|---|---|
| gk-0013 | Options: The Northern Hemisphere · Equally in both hemispheres · Mostly along the equator · **The Southern Hemisphere** (were The Northern Hemisphere · The Arctic · Along the equator only · **The Southern Hemisphere**) | 'The Arctic' overlapped the north and 'Along the equator only' gave itself away |
| gk-0014 | Options: Water · Muscle · **Fat** · Salt (were Water · Milk · **Fat** · Air) | 'Milk' and 'Air' were not plausible at Medium |
| gk-0062 | easy → medium | the exact UN membership is not Easy for most players |
| gk-0074 | Options: The Magna Carta · The Communist Manifesto · **The US Constitution** · The US Declaration of Independence (were The Magna Carta · The Communist Manifesto · **The US Constitution** · The Bible) | 'The Bible' was a throwaway; the Declaration is the real confusion |
| gk-0083 | Options: **Artificial intelligence** · Automated information · Artificial interface · Advanced integration (were **Artificial intelligence** · Automatic internet · Advanced input · Applied information) | the review's example ('Automatic internet'); all four now sound technical |
| gk-0117 | Options: A volcanologist · A meteorologist · **A seismologist** · An oceanographer (were A volcanologist · A meteorologist · **A seismologist** · A geologist only) | 'A geologist only' read as a trick |
| gk-0119 | Options: Barrels · Clocks · Pottery · **Maps** (were Cartoons · Carts · Cards · **Maps**) | 'Cartoons / Carts / Cards' were puns on the word, not plausible trades |
| gk-0120 | medium → easy | two players in chess is Easy |
| gk-0129 | Retired: "What is the plural of "mouse", the animal?" | English grammar that can't be translated (ADR-0027), with three joke options |
| gk-0130 | Options: **A person who speaks many languages** · A shape with many sides · Someone who studies many religions · Someone who has lived in many countries (were **A person who speaks many languages** · A many-sided shape · A type of parrot · A famous poem) | 'A type of parrot' and 'A famous poem' were jokes at Medium |
| gk-0132 | Options: Rome · **Paris** · Las Vegas · Vienna (were Rome · **Paris** · Las Vegas · Lagos) | 'Lagos' was out of place for a European nickname |
| gk-0134 | easy → medium | Australia's coat of arms is not Easy for most of the world |
| gk-0137 | medium → hard | the Nepali name, with the Tibetan name as a distractor, is Hard |

### Science (17)

| Ref | Change | Why |
|---|---|---|
| sc-0027 | Options: Silicon · Boron · **Carbon** · Iron (were Silicon · Quartz · **Carbon** · Iron) | 'Quartz' is not an element, so it fell away |
| sc-0035 | Options: A tadpole · A nymph · **A caterpillar** · A maggot (were A tadpole · A larva fly · **A caterpillar** · A grub worm) | 'A larva fly' and 'A grub worm' were made-up names |
| sc-0044 | Options: The triple point · **Absolute zero** · The freezing point · The dew point (were Deep freeze · **Absolute zero** · The freezing point · The dew point) | 'Deep freeze' was not a scientific term at Hard |
| sc-0058 | medium → easy | O for oxygen is Easy |
| sc-0059 | medium → easy | the question names the symbol and 'all known life' |
| sc-0063 | medium → easy | breathing out carbon dioxide is Easy |
| sc-0068 | medium → easy | herbivores is Easy |
| sc-0070 | Retired: "What do bees make from flower nectar?" | repeats gk-0006 (which insects make honey), with a weak 'Wax only' option |
| sc-0071 | medium → easy | roots take in water is Easy |
| sc-0074 | Options: **Igneous, sedimentary and metamorphic** · Granite, marble and chalk · Volcanic, coastal and mountain · Crystal, fossil and ore (were Hard, soft and liquid · Granite, marble and chalk · Lava, sand and clay · **Igneous, sedimentary and metamorphic**) | 'Hard, soft and liquid' was a joke at Medium |
| sc-0080 | Options: Makes it brighter · **Splits it into colours** · Turns it into heat · Focuses it to a point (were Makes it brighter · **Splits it into colours** · Turns it into heat · Makes it invisible) | 'Makes it invisible' was not plausible |
| sc-0094 | medium → hard | Ibn al-Haytham among three other scholars of his era is Hard |
| sc-0097 | medium → hard | Tu Youyou among three other Chinese scientists is Hard |
| sc-0105 | Options: A single helix · A triple helix · **A double helix** · A branched chain (were A single ring · A cube · **A double helix** · A flat sheet) | 'A cube' and 'A flat sheet' gave it away |
| sc-0109 | Options: **Pangaea** · Gondwana · Rodinia · Laurasia (were **Pangaea** · Gondwana · Atlantis · Laurasia) | 'Atlantis' was a myth among real supercontinents |
| sc-0112 | medium → hard | Chien-Shiung Wu's parity experiment is Hard |
| sc-0120 | medium → hard | the Enhanced Fujita scale is Hard |

### Geography (7)

| Ref | Change | Why |
|---|---|---|
| geo-0053 | easy → medium | most guess Cape Town or Johannesburg; not Easy |
| geo-0054 | easy → medium | Addis Ababa is not Easy for most of the world |
| geo-0056 | easy → medium | Casablanca is the common wrong guess; not Easy |
| geo-0081 | Options: West Africa · North Africa · Southern Africa · **East Africa** (were West Africa · North Africa · Central Africa only · **East Africa**) | 'Central Africa only' read as a trick |
| geo-0122 | Options: **Uluru** · Kata Tjuta · Mount Augustus · Mount Kosciuszko (were **Uluru** · Kata Tjuta · Ayers Peak · Mount Kosciuszko) | 'Ayers Peak' was a made-up name close to Ayers Rock, Uluru's other name, so it was a trap rather than a fair option |
| geo-0135 | Retired: "Suva is the capital of which Pacific island country?" | repeats geo-0114 (the capital of Fiji is Suva) |
| geo-0137 | Retired: "The Atacama, one of the driest places on Earth, is mostly in which country?" | repeats geo-0092 (the Atacama) |

### History (12)

| Ref | Change | Why |
|---|---|---|
| hi-0006 | Options: The Behistun Inscription · The Narmer Palette · The Mesha Stele · **The Rosetta Stone** (were The Blarney Stone · The Stone of Scone · The Moonstone · **The Rosetta Stone**) | the Blarney Stone and the Moonstone (a novel) were not plausible; now four real ancient inscribed stones |
| hi-0028 | Options: France · **Great Britain** · Germany · The United States (were France · **Great Britain** · Germany · the United States) | 'the United States' capitalised like every other option |
| hi-0052 | Options: France · **Greece** · England · The United States (were France · **Greece** · England · the United States) | 'the United States' capitalised like every other option |
| hi-0059 | Options: Mapungubwe · **Great Zimbabwe** · Kilwa Kisiwani · Aksum (were Great Ghana · **Great Zimbabwe** · Great Benin · Great Mali) | 'Great Ghana / Great Benin / Great Mali' were made-up names that gave the pattern away; now real African stone cities |
| hi-0083 | Question: "Which Roman emperor moved the capital to Byzantium in AD 330?" (was "Which Roman emperor moved the capital to Byzantium, renamed Constantinople?") | the question said 'renamed Constantinople', which named the answer |
| hi-0084 | Question: "Which ancient wonder was a giant bronze statue of the sun god Helios?" (was "Which ancient wonder, a giant statue of the sun god Helios, stood on the Greek island of Rhodes?")<br>Options: The Statue of Zeus at Olympia · The Mausoleum at Halicarnassus · The Lighthouse of Alexandria · **The Colossus of Rhodes** (were The Statue of Zeus · The Mausoleum · The Pharos · **The Colossus of Rhodes**) | the question named Rhodes, and so did the answer |
| hi-0093 | Retired: "Which country did Mahatma Gandhi lead a famous Salt March in, in 1930?" | 'Gandhi led a Salt March in which country' repeats hi-0038 (Gandhi, India) |
| hi-0104 | Question: "Which Chinese dynasty first unified China, in 221 BC?" (was "Which Chinese dynasty, led by Qin Shi Huang, first unified China in 221 BC?") | the question named Qin Shi Huang, and the answer was the Qin dynasty |
| hi-0112 | Options: **The Maya** · The Aztecs · The Incas · The Olmecs (were **The Maya** · The Aztecs · The Incas · The Toltecs only) | 'The Toltecs only' read as a trick |
| hi-0128 | medium → easy | 'Australian' in the question points straight to the answer, so it is Easy |
| hi-0133 | Options: **Solidarity** · Civic Forum · New Forum · Sąjūdis (were **Solidarity** · Unity · Freedom · Workers' Voice) | 'Unity / Freedom / Workers' Voice' were made up; now real 1980s reform movements of Central and Eastern Europe |
| hi-0134 | medium → hard | the Majapahit Empire on Java is Hard for most players |

### Civics (14)

| Ref | Change | Why |
|---|---|---|
| cv-0003 | Options: Federal, state and local · Army, navy and air force · **Legislative, executive and judicial** · Elected, appointed and hereditary (were Federal, state and local · Army, navy and air force · **Legislative, executive and judicial** · Upper, lower and middle) | 'Upper, lower and middle' was not plausible |
| cv-0033 | Options: **A system of racial segregation** · A programme of land reform · A set of trade sanctions · A form of proportional voting (were A South African trading company · A treaty that ended a war · A type of election · **A system of racial segregation in South Africa**) | the answer was much longer than the rest; all four are now similar policy terms |
| cv-0041 | medium → hard | Sirimavo Bandaranaike, among three better-known women leaders is Hard for most players |
| cv-0044 | Options: One run by the army · **One formed by two or more parties** · One with no opposition · One led by a monarch (were One run by the army · **One formed by two or more parties working together** · One with no parliament · One led by a king) | the answer was much longer than the rest |
| cv-0047 | Options: **How people are treated in war** · Trade between countries · Use of the oceans · The rights of workers (were **How people are treated in war** · International trade · Air travel · The internet) | 'Air travel' and 'The internet' were not plausible for an 1860s-1940s treaty |
| cv-0056 | Options: **A rivalry between the US and the Soviet Union** · A war between Britain and Argentina · A trade war between the US and Japan · A border dispute between China and India (were **A long rivalry between the US and the Soviet Union** · A war fought in the Arctic · A trade war over oil · A war in Antarctica) | 'A war fought in the Arctic' and 'A war in Antarctica' were jokes at Medium |
| cv-0081 | Options: Collecting taxes · **Managing a country's money and interest rates** · Running elections · Setting the national budget (were Collecting taxes · **Managing a country's money and interest rates** · Running elections · Printing newspapers) | 'Printing newspapers' was a joke at Medium |
| cv-0090 | Options: **States that share power with a central government** · A country run entirely from its capital · Independent countries in a trade bloc · A country with several monarchs (were **A union of states with shared and separate powers** · A country with no states · A group of monarchies · A military alliance) | the answer was much longer than the rest |
| cv-0099 | medium → hard | the Althing, among three other Nordic parliaments is Hard for most players |
| cv-0100 | medium → hard | Kiribati and its four hemispheres is Hard for most players |
| cv-0104 | Retired: "The Treaty of Waitangi (1840) is a founding document of which country?" | repeats hi-0130 (the Treaty of Waitangi, New Zealand) |
| cv-0106 | medium → hard | Finland's 1906 first, among three Nordic neighbours is Hard for most players |
| cv-0112 | Options: The Nordic Council · The Barents Euro-Arctic Council · **The Arctic Council** · The Northern Forum (were The Nordic Council · The Barents Forum · **The Arctic Council** · The Polar Union) | 'The Polar Union' was made up; now four real northern bodies |
| cv-0113 | medium → hard | East Timor's 2002 independence is Hard for most players |

### Tech (12)

| Ref | Change | Why |
|---|---|---|
| te-0001 | Options: World Wireless Web · **World Wide Web** · Wide Web World · World Web Wire (were World Wireless Web · **World Wide Web** · Wide Web World · Web of World Words) | two light-hearted options in Easy ('Web of World Words'); ADR-0026 allows one |
| te-0032 | Options: By carving a block · By pouring into a mould · **Layer by layer** · By pressing a sheet (were By carving a block · By folding paper · **Layer by layer** · By blowing glass) | 'By folding paper' and 'By blowing glass' were not plausible |
| te-0041 | Options: **A square barcode read by cameras** · A kind of wireless chip · A secure password · A screen resolution (were **A square barcode read by cameras** · A type of battery · A computer password · A computer virus) | 'A type of battery' was not plausible |
| te-0044 | Options: Storage inside your phone · Wi-Fi from satellites · **Servers you reach over the internet** · A backup on a USB stick (were Weather data · A type of screen · Wi-Fi on aeroplanes · **Computers and storage reached over the internet**) | the answer was much longer, and 'Weather data' was a pun |
| te-0056 | Options: Mae Jemison · **Mark Shuttleworth** · Patrice Motsepe · Elon Musk (were Elon Musk · **Mark Shuttleworth** · Patrice Motsepe · Jeff Bezos) | Jeff Bezos was not plausible as an African |
| te-0065 | medium → hard | Ray Tomlinson, the first network email is Hard for most players |
| te-0069 | Options: **Tricking people into giving away passwords** · Copying games without paying · Flooding a website with fake traffic · Tracking where a phone is (were **Tricking people into giving away passwords or details** · A kind of computer game · A way to speed up the internet · Fishing with a drone) | 'Fishing with a drone' was a joke at Medium, and the answer was much longer |
| te-0072 | medium → hard | Dartmouth College, 1956 is Hard for most players |
| te-0078 | medium → hard | Bell Labs, the transistor is Hard for most players |
| te-0080 | medium → easy | Apple makes the iPad is Easy |
| te-0086 | Options: **A program that spreads and damages computers** · A fault in the screen · A slow internet connection · A full hard drive (were A broken screen · A slow internet connection · **A program that spreads and damages computers** · A cold caught from a keyboard) | 'A cold caught from a keyboard' was a joke at Medium |
| te-0090 | medium → hard | Skype's Estonian programmers is Hard for most players |

### Faith & Beliefs (9)

| Ref | Change | Why |
|---|---|---|
| fb-0019 | Options: **A bodhi (fig) tree** · A mango tree · A neem tree · A palm tree (were **A bodhi tree, a kind of fig** · An oak tree · A baobab tree · A palm tree) | the answer was longer, and an oak or baobab is out of place in northern India |
| fb-0036 | medium → hard | Yoruba orishas are Hard for most of the world |
| fb-0056 | Options: The Catholic Church · **The Coptic Orthodox Church** · The Greek Orthodox Church · The Coptic Evangelical Church (were The Catholic Church · **The Coptic Orthodox Church** · The Church of England · The Methodist Church) | the Church of England and the Methodist Church were not plausible in Egypt |
| fb-0060 | medium → easy | the mother of Jesus is Easy |
| fb-0070 | medium → hard | the exact number of surahs is Hard |
| fb-0071 | medium → hard | the name of the opening surah is Hard for most players |
| fb-0087 | medium → hard | langar is Hard for most of the world |
| fb-0089 | medium → hard | the founder of the Baháʼí Faith is Hard |
| fb-0097 | medium → hard | the marae is Hard outside Oceania |

### Fun & Weird (17)

| Ref | Change | Why |
|---|---|---|
| fw-0003 | Options: They are born pink · Pink mud they roll in · **Pigments in their food** · The colour of their blood (were They are born bright pink · They roll in pink mud · **Because of pigments in the food they eat** · Sunburn from standing in the sun) | 'Sunburn' at Medium, and the answer was much longer |
| fw-0008 | Options: It gives birth underwater · **It lays eggs** · The father carries the eggs · Its babies hatch from its back (were It gives birth underwater · **It lays eggs, though it's a mammal** · The father carries the eggs · Its babies hatch from its back) | 'though it's a mammal' made the answer stand out |
| fw-0010 | Options: Swimming · Hunting insects · Grooming each other · **Sleeping** (were Swimming · Hunting insects · Climbing mountains · **Sleeping**) | 'Climbing mountains' was not plausible |
| fw-0014 | Options: Glow in the dark · Change colour like a chameleon · Survive being frozen solid · **Regrow lost body parts** (were Glow in the dark · Change colour like a chameleon · Breathe fire · **Regrow lost body parts**) | 'Breathe fire' was a joke at Medium |
| fw-0021 | Options: **Water inside turning to steam** · Air pumped in by the machine · The oil exploding · Sugar melting inside (were **Water inside the kernel turning to steam** · Air pumped in by the machine · The oil exploding · Sugar melting inside) | the answer was much longer than the rest |
| fw-0033 | Options: **No two zebras are the same** · They change with the seasons · They fade as zebras age · Males and females share one pattern (were **No two zebras have the same pattern** · They glow in the dark · They change with the seasons · They are all exactly the same) | two light-hearted options in Easy ('glow in the dark', 'all exactly the same'); ADR-0026 allows one |
| fw-0039 | Options: Upside down on the seabed · Floating on their backs · **With half their brain at a time** · They never sleep (were Upside down on the seabed · Only on land · **With half their brain at a time** · They never sleep) | 'Only on land' was a joke at Hard |
| fw-0044 | Options: Air blown in by machines · **Gas made by bacteria** · Salt crystals dissolving · Water drying out as it ages (were Mice nibbling it · **Gas bubbles made by bacteria** · Air blown in by machines · Drilling by cheesemakers) | 'Mice nibbling it' and 'Drilling by cheesemakers' were jokes at Medium |
| fw-0047 | Options: **Their belly skin is see-through** · They glow under moonlight · They glide between trees · They live under ice (were They are made of glass · They can fly · **You can see their insides through their belly skin** · They live in snow) | 'They are made of glass' and 'They can fly', and the answer was much longer |
| fw-0069 | Retired: "What is a "palindrome"?" | repeats gk-0026 (a palindrome) |
| fw-0071 | Retired: "What is the fear of spiders called?" | repeats gk-0054 (arachnophobia) |
| fw-0087 | Options: **Poisonous to eat** · Warm-blooded · Blind · Toothless (were **Poisonous to eat** · Able to fly · Warm-blooded · Blind) | 'Able to fly' was a joke at Medium |
| fw-0095 | Options: A set of Highland bagpipes · **A pleated knee-length garment** · A fast Highland folk dance · A soft woollen hat (were A type of bagpipe · **A knee-length pleated skirt for men** · A Highland dance · A woollen hat) | the answer was much longer and the only one that described clothing in detail |
| fw-0109 | Options: Glasses · Eggs · **Plates** · Bowls (were Glasses · Eggs · **Plates** · Pots of honey) | 'Pots of honey' was not plausible |
| fw-0114 | Options: **It is one of Europe's longest place names** · It has no vowels · It reads the same backwards · It has no official spelling (were **It is one of the longest place names in Europe** · It has no vowels · It reads the same backwards · It is in Chinese) | 'It is in Chinese' was a joke at Medium |
| fw-0116 | Retired: "Which animal is a national symbol of Australia and appears on its coat of arms with the emu?" | repeats gk-0134 (the kangaroo and emu on Australia's coat of arms) |
| fw-0120 | Retired: "In which country is Songkran, the New Year festival famous for huge water fights, celebrated?" | repeats fw-0090 (Songkran, Thailand) |

### Movies & TV (8)

| Ref | Change | Why |
|---|---|---|
| tv-0061 | medium → hard | Wings, the first Best Picture is Hard for most players |
| tv-0064 | Retired: "Which film series follows the archaeologist Indiana Jones?" | 'Which film series follows Indiana Jones?' had the answer 'Indiana Jones' |
| tv-0066 | Question: "Which film character's famous line is "I'll be back"?" (was "Which character says "I'll be back" in "The Terminator"?") | the question named The Terminator, which was the answer |
| tv-0094 | medium → hard | FESPACO in Ouagadougou is Hard for most players |
| tv-0107 | medium → hard | A Separation, among three other Iranian films is Hard for most players |
| tv-0116 | Question: "Which Disney film follows a Polynesian girl who sails the ocean to save her island?" (was "Which Disney film follows a Polynesian girl who sails the ocean with the demigod Maui?") | the question named Maui, the answer to tv-0036, so one gave the other away in the same game |
| tv-0128 | Retired: "Which Indian film's song "Naatu Naatu" won the Oscar for Best Original Song in 2023?" | repeats tv-0096 (Naatu Naatu, RRR) |
| tv-0130 | Retired: "Which Japanese studio made "Spirited Away" and "My Neighbor Totoro"?" | repeats tv-0075 (Spirited Away and My Neighbor Totoro, Studio Ghibli and Miyazaki) |

### Music (8)

| Ref | Change | Why |
|---|---|---|
| mu-0031 | Options: Norway · Denmark · **Sweden** · The Netherlands (were Norway · Denmark · **Sweden** · the Netherlands) | 'the Netherlands' capitalised like every other option |
| mu-0131 | Options: Carlos Gardel · Osvaldo Pugliese · Alberto Ginastera · **Astor Piazzolla** (were Carlos Gardel · Ástor Gómez · Alberto Ginastera · **Astor Piazzolla**) | 'Ástor Gómez' was a made-up name close to the answer; now a real tango composer |
| mu-0133 | Retired: "The tango began in the port cities of Argentina and which other country?" | repeats mu-0099 (the tango, Argentina and Uruguay) |
| mu-0134 | Retired: "Bossa nova is a style of music from which country?" | repeats mu-0101 (bossa nova, Brazil) |
| mu-0135 | Retired: "Gamelan, an orchestra of gongs and metal keyboards, is famous on which islands?" | repeats mu-0111 (the gamelan, Indonesia) |
| mu-0136 | Retired: "The didgeridoo is a traditional wind instrument of which people?" | repeats mu-0020 (the didgeridoo, Australia) |
| mu-0138 | Retired: "Throat singing, in which one singer makes two notes at once, is a tradition of which country's herders?" | repeats mu-0112 (throat singing, Mongolia) |
| mu-0139 | Retired: "The balalaika, a stringed instrument with a triangular body, comes from which country?" | repeats mu-0108 (the balalaika, Russia) |

### Sports (6)

| Ref | Change | Why |
|---|---|---|
| sp-0024 | Options: The United States · **Jamaica** · Trinidad and Tobago · Kenya (were the United States · **Jamaica** · Trinidad and Tobago · Kenya) | 'the United States' capitalised like every other option |
| sp-0064 | easy → medium | rugby league's 13 is not Easy (rugby union's 15 is rated Hard) |
| sp-0097 | Options: The siva · The hula · **The haka** · The poi (were The siva · The hula · **The haka** · The tango) | 'The tango' was out of place among Pacific dances |
| sp-0132 | Retired: "In which country was taekwondo developed?" | repeats sp-0017 (taekwondo, Korea) |
| sp-0135 | Retired: "Sumo wrestling is the national sport of which country?" | repeats sp-0015 (sumo, Japan) |
| sp-0137 | Options: Scottish Highlanders · The Aztecs · The Vikings · **Indigenous North Americans** (were Scottish Highlanders · The Aztecs · The Vikings · **Indigenous peoples of North America**) | the answer was much longer than the rest |
