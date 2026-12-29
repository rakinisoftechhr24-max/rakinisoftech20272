// Curated teaching text in English, Marathi and Hindi. Each block is written for the
// classroom in that language: the term a teacher would use, one worked number, and one
// question the student can try. Nothing here is a machine translation of the English.
export const CONTENT_A = {
  en: {
    quadratic: {
      title: "Quadratic equations",
      explain: "A quadratic equation has the form ax² + bx + c = 0 with a ≠ 0. Its roots come from x = (−b ± √(b² − 4ac)) / 2a, and the discriminant b² − 4ac tells you how many real roots exist.",
      example: "For x² + x − 6 = 0, a = 1, b = 1, c = −6, so the roots are 2 and −3.",
      practice: "Solve 2x² − 7x + 3 = 0 and state the discriminant.",
    },
    newton: {
      title: "Newton's laws of motion",
      explain: "The first law says a body keeps its velocity until a net force acts; the second law says F = ma; the third says every action has an equal and opposite reaction.",
      example: "A 2 kg cart pushed with 6 N accelerates at 3 m/s².",
      practice: "A 5 kg box accelerates at 2 m/s². What net force acts on it?",
    },
    balancing: {
      title: "Balancing chemical equations",
      explain: "Atoms are conserved in a reaction, so each element must have the same number of atoms on both sides. Balance by changing coefficients only, never subscripts.",
      example: "2H₂ + O₂ → 2H₂O has 4 H and 2 O on each side.",
      practice: "Balance Fe + O₂ → Fe₂O₃.",
    },
    photosynthesis: {
      title: "Photosynthesis",
      explain: "Green plants use light energy to turn carbon dioxide and water into glucose and oxygen inside the chloroplast. Chlorophyll absorbs the light, water is split, and the Calvin cycle fixes carbon dioxide.",
      example: "6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂.",
      practice: "Name the two stages of photosynthesis and where each one happens.",
    },
    "binary-search": {
      title: "Binary search and O(log n)",
      explain: "Binary search halves a sorted list at every step, so it needs about log₂ n comparisons. Doubling the data adds only one step.",
      example: "Searching 1024 sorted items takes at most 10 comparisons.",
      practice: "How many comparisons at most for 1,000,000 sorted items?",
    },
    "index-error": {
      title: "Python IndexError",
      explain: "An IndexError means the index you asked for lies outside the list. Python counts from 0, so a list of length n ends at n − 1.",
      example: "items = [4, 7] then items[2] raises IndexError, because only 0 and 1 exist.",
      practice: "Why does names[-3] fail for a list of two names?",
    },
    units: {
      title: "SI units and dimensional analysis",
      explain: "Every physical quantity has a dimension, and both sides of a correct equation must have the same one. Checking dimensions catches algebra mistakes before you compute numbers.",
      example: "Force has dimension M L T⁻², so N = kg·m/s².",
      practice: "Show that J and kg·m²/s² have the same dimension.",
    },
    "past-tense": {
      title: "Past simple and present perfect",
      explain: "The past simple names a finished time; the present perfect links a past action to now and does not take a finished-time word such as 'yesterday'.",
      example: "I went to school yesterday. / I have finished my homework.",
      practice: "Choose: 'She ___ (go) to Pune last week.'",
    },
    "debit-credit": {
      title: "Debit and credit",
      explain: "A debit records the receiving side of an account and a credit records the giving side. Assets and expenses increase with a debit; liabilities, capital and income increase with a credit.",
      example: "Buying furniture for cash debits Furniture and credits Cash.",
      practice: "Which side increases when the business pays rent?",
    },
    ww1: {
      title: "Causes of the First World War",
      explain: "The war grew from four long pressures: militarism and arms races, rival alliance blocs, imperial competition, and nationalism in the Balkans. The 1914 assassination of Franz Ferdinand was the trigger, not the cause.",
      example: "The alliance system turned a local Balkan quarrel into a European war within weeks.",
      practice: "Name two long-term causes and one immediate trigger.",
    },
    "lit-review": {
      title: "Writing a literature review",
      explain: "A literature review groups existing work by theme, states what each study found, and then names the gap your work fills. Every claim carries a citation to a real source.",
      example: "Three studies agree that spaced practice beats cramming, but none tests Class 9 students in Marathi medium.",
      practice: "Write one sentence naming a gap after summarising two studies.",
    },
    "study-plan": {
      title: "A spaced study plan",
      explain: "Spaced repetition beats cramming: revisit a topic after one day, three days and a week, and test yourself instead of re-reading. End each session by writing what you could not recall.",
      example: "Day 1 learn, day 2 recall, day 4 practice, day 8 test.",
      practice: "Plan four revision dates for an exam in two weeks.",
    },
  },

  mr: {
    quadratic: {
      title: "वर्गसमीकरण",
      explain: "वर्गसमीकरणाचे स्वरूप ax² + bx + c = 0 असे असते, जिथे a ≠ 0. मुळे x = (−b ± √(b² − 4ac)) / 2a या सूत्राने मिळतात आणि विवेचक b² − 4ac किती वास्तव मुळे आहेत हे सांगतो.",
      example: "x² + x − 6 = 0 येथे a = 1, b = 1, c = −6, म्हणून मुळे 2 आणि −3 आहेत.",
      practice: "2x² − 7x + 3 = 0 सोडवा आणि विवेचक सांगा.",
    },
    newton: {
      title: "न्यूटनचे गतीचे नियम",
      explain: "पहिला नियम सांगतो की निव्वळ बल कार्य करत नाही तोपर्यंत वस्तूचा वेग बदलत नाही; दुसरा नियम F = ma देतो; तिसरा नियम सांगतो की प्रत्येक क्रियेला समान व विरुद्ध प्रतिक्रिया असते.",
      example: "2 किलो वस्तुमानाच्या गाडीवर 6 N बल लावल्यास प्रवेग 3 m/s² होतो.",
      practice: "5 किलो वस्तूचा प्रवेग 2 m/s² असेल तर निव्वळ बल किती?",
    },
    balancing: {
      title: "रासायनिक समीकरण संतुलित करणे",
      explain: "अभिक्रियेत अणू नष्ट होत नाहीत, म्हणून दोन्ही बाजूंना प्रत्येक मूलद्रव्याचे अणू समान असावेत. संतुलन फक्त गुणांक बदलून करा, पादांक (subscript) कधीही बदलू नका.",
      example: "2H₂ + O₂ → 2H₂O मध्ये दोन्ही बाजूंना 4 H आणि 2 O आहेत.",
      practice: "Fe + O₂ → Fe₂O₃ संतुलित करा.",
    },
    photosynthesis: {
      title: "प्रकाशसंश्लेषण",
      explain: "हिरव्या वनस्पती प्रकाश ऊर्जा वापरून कार्बन डायऑक्साइड व पाण्यापासून ग्लुकोज आणि ऑक्सिजन तयार करतात; हे कार्य पर्णहरित असलेल्या हरितलवकात होते.",
      example: "6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂.",
      practice: "प्रकाशसंश्लेषणाचे दोन टप्पे आणि ते कोठे होतात ते सांगा.",
    },
    "binary-search": {
      title: "बायनरी शोध आणि O(log n)",
      explain: "बायनरी शोध प्रत्येक पायरीत क्रमवारीत असलेली यादी अर्धी करतो, म्हणून सुमारे log₂ n तुलना लागतात. माहिती दुप्पट झाली तर फक्त एक पायरी वाढते.",
      example: "1024 क्रमवार मूल्यांमध्ये जास्तीत जास्त 10 तुलना लागतात.",
      practice: "10,00,000 क्रमवार मूल्यांसाठी जास्तीत जास्त किती तुलना?",
    },
    "index-error": {
      title: "Python मधील IndexError",
      explain: "IndexError म्हणजे तुम्ही मागितलेला क्रमांक यादीच्या बाहेर आहे. Python मध्ये मोजणी 0 पासून सुरू होते, आणि n लांबीच्या यादीचा शेवटचा क्रमांक n − 1 असतो.",
      example: "items = [4, 7] असल्यास items[2] वर IndexError येतो, कारण फक्त 0 आणि 1 आहेत.",
      practice: "दोन नावांच्या यादीत names[-3] का चालत नाही?",
    },
    units: {
      title: "SI एकके आणि मितीय विश्लेषण",
      explain: "प्रत्येक भौतिक राशीला मिती असते आणि बरोबर समीकरणात दोन्ही बाजूंची मिती समान असते. मिती तपासल्यास आकडेमोडीपूर्वीच बीजगणितातील चुका लक्षात येतात.",
      example: "बलाची मिती M L T⁻² आहे, म्हणून N = kg·m/s².",
      practice: "J आणि kg·m²/s² यांची मिती समान आहे हे दाखवा.",
    },
    "past-tense": {
      title: "साधा भूतकाळ आणि पूर्ण वर्तमानकाळ",
      explain: "साधा भूतकाळ संपलेल्या वेळेचा उल्लेख करतो; पूर्ण वर्तमानकाळ भूतकाळातील कृती आजपर्यंत जोडतो आणि 'yesterday' सारखा संपलेला काळ त्यासोबत वापरत नाहीत.",
      example: "I went to school yesterday. / I have finished my homework.",
      practice: "निवडा: 'She ___ (go) to Pune last week.'",
    },
    "debit-credit": {
      title: "नावे आणि जमा",
      explain: "नावे (debit) खात्याची घेण्याची बाजू आणि जमा (credit) देण्याची बाजू दाखवते. मालमत्ता व खर्च नाव्याने वाढतात, तर देणी, भांडवल व उत्पन्न जमेने वाढतात.",
      example: "रोखीने फर्निचर विकत घेतल्यास Furniture खाते नावे आणि Cash खाते जमा होते.",
      practice: "व्यवसाय भाडे देतो तेव्हा कोणती बाजू वाढते?",
    },
    ww1: {
      title: "पहिल्या महायुद्धाची कारणे",
      explain: "हे युद्ध चार दीर्घकालीन दडपणांतून उद्भवले: लष्करी स्पर्धा, विरोधी सैन्य-करार गट, साम्राज्यवादी स्पर्धा आणि बाल्कनमधील राष्ट्रवाद. 1914 मधील फ्रांझ फर्डिनांडची हत्या कारण नव्हे, तर ठिणगी होती.",
      example: "करारांच्या जाळ्यामुळे बाल्कनमधील स्थानिक वाद काही आठवड्यांत युरोपीय युद्ध बनला.",
      practice: "दोन दीर्घकालीन कारणे आणि एक तात्काळ ठिणगी सांगा.",
    },
    "lit-review": {
      title: "संशोधन आढावा लिहिणे",
      explain: "संशोधन आढाव्यात विद्यमान संशोधन विषयानुसार गटबद्ध करतात, प्रत्येक अभ्यासाने काय सिद्ध केले ते सांगतात आणि मग तुमचे कार्य कोणती पोकळी भरते हे स्पष्ट करतात. प्रत्येक विधानाला खर्या स्रोताचा संदर्भ द्यावा.",
      example: "तीन अभ्यास सांगतात की अंतराने केलेला सराव उत्तम; पण मराठी माध्यमातील इयत्ता 9 च्या विद्यार्थ्यांवर कोणीही चाचणी केलेली नाही.",
      practice: "दोन अभ्यासांचा सारांश देताना एका वाक्यात पोकळी सांगा.",
    },
    "study-plan": {
      title: "अंतराने अभ्यासाची योजना",
      explain: "अंतराने केलेला उजळणीचा सराव एकाच वेळी केलेल्या घोकंपट्टीपेक्षा चांगला परिणाम देतो: एक दिवस, तीन दिवस आणि आठवड्यानंतर विषय पुन्हा पाहा आणि फक्त वाचन न करता स्वतःची चाचणी घ्या.",
      example: "दिवस 1 शिका, दिवस 2 आठवण, दिवस 4 सराव, दिवस 8 चाचणी.",
      practice: "दोन आठवड्यांनी परीक्षा असेल तर चार उजळणीच्या तारखा ठरवा.",
    },
  },

  hi: {
    quadratic: {
      title: "द्विघात समीकरण",
      explain: "द्विघात समीकरण का रूप ax² + bx + c = 0 होता है, जहाँ a ≠ 0. इसके मूल x = (−b ± √(b² − 4ac)) / 2a से मिलते हैं और विविक्तकर b² − 4ac बताता है कि कितने वास्तविक मूल हैं.",
      example: "x² + x − 6 = 0 में a = 1, b = 1, c = −6, इसलिए मूल 2 और −3 हैं.",
      practice: "2x² − 7x + 3 = 0 हल करें और विविक्तकर बताएँ.",
    },
    newton: {
      title: "न्यूटन के गति नियम",
      explain: "पहला नियम कहता है कि बिना कुल बल के वेग नहीं बदलता; दूसरा नियम F = ma देता है; तीसरा नियम कहता है कि हर क्रिया की समान और विपरीत प्रतिक्रिया होती है.",
      example: "2 किग्रा की गाड़ी पर 6 N बल लगे तो त्वरण 3 m/s² होता है.",
      practice: "5 किग्रा की वस्तु का त्वरण 2 m/s² हो तो कुल बल कितना है?",
    },
    balancing: {
      title: "रासायनिक समीकरण संतुलित करना",
      explain: "अभिक्रिया में परमाणु नष्ट नहीं होते, इसलिए दोनों पक्षों में हर तत्व के परमाणु बराबर होने चाहिए. संतुलन केवल गुणांक बदलकर करें, सूचकांक (subscript) कभी न बदलें.",
      example: "2H₂ + O₂ → 2H₂O में दोनों पक्षों में 4 H और 2 O हैं.",
      practice: "Fe + O₂ → Fe₂O₃ को संतुलित करें.",
    },
    photosynthesis: {
      title: "प्रकाश संश्लेषण",
      explain: "हरे पौधे प्रकाश ऊर्जा से कार्बन डाइऑक्साइड और पानी से ग्लूकोज तथा ऑक्सीजन बनाते हैं; यह कार्य क्लोरोफिल वाले हरितलवक में होता है.",
      example: "6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂.",
      practice: "प्रकाश संश्लेषण के दो चरण और उनके स्थान बताएँ.",
    },
    "binary-search": {
      title: "बाइनरी खोज और O(log n)",
      explain: "बाइनरी खोज हर चरण में क्रमबद्ध सूची को आधा कर देती है, इसलिए लगभग log₂ n तुलनाएँ लगती हैं. डेटा दोगुना होने पर केवल एक चरण बढ़ता है.",
      example: "1024 क्रमबद्ध मानों में अधिकतम 10 तुलनाएँ लगती हैं.",
      practice: "10,00,000 क्रमबद्ध मानों के लिए अधिकतम कितनी तुलनाएँ?",
    },
    "index-error": {
      title: "Python में IndexError",
      explain: "IndexError का अर्थ है कि माँगा गया सूचकांक सूची से बाहर है. Python में गिनती 0 से शुरू होती है और n लंबी सूची का अंतिम सूचकांक n − 1 होता है.",
      example: "items = [4, 7] में items[2] से IndexError आता है, क्योंकि केवल 0 और 1 हैं.",
      practice: "दो नामों की सूची में names[-3] क्यों विफल होता है?",
    },
    units: {
      title: "SI मात्रक और विमीय विश्लेषण",
      explain: "हर भौतिक राशि की एक विमा होती है और सही समीकरण में दोनों पक्षों की विमा समान होती है. विमा जाँचने से गणना से पहले ही बीजगणित की गलती पकड़ में आती है.",
      example: "बल की विमा M L T⁻² है, इसलिए N = kg·m/s².",
      practice: "दिखाएँ कि J और kg·m²/s² की विमा समान है.",
    },
    "past-tense": {
      title: "सामान्य भूतकाल और पूर्ण वर्तमान काल",
      explain: "सामान्य भूतकाल किसी समाप्त समय को बताता है; पूर्ण वर्तमान काल भूतकाल की क्रिया को वर्तमान से जोड़ता है और 'yesterday' जैसे समाप्त समय के शब्दों के साथ नहीं आता.",
      example: "I went to school yesterday. / I have finished my homework.",
      practice: "चुनें: 'She ___ (go) to Pune last week.'",
    },
    "debit-credit": {
      title: "नामे और जमा",
      explain: "नामे (debit) खाते का लेने वाला पक्ष और जमा (credit) देने वाला पक्ष दिखाता है. संपत्ति और व्यय नामे से बढ़ते हैं, जबकि देनदारी, पूँजी और आय जमा से बढ़ते हैं.",
      example: "नकद में फर्नीचर खरीदने पर Furniture नामे और Cash जमा होता है.",
      practice: "व्यवसाय किराया देता है तब कौन-सा पक्ष बढ़ता है?",
    },
    ww1: {
      title: "प्रथम विश्व युद्ध के कारण",
      explain: "यह युद्ध चार दीर्घकालिक दबावों से बना: सैन्य होड़, विरोधी गठबंधन, साम्राज्यवादी प्रतिस्पर्धा और बाल्कन राष्ट्रवाद. 1914 में फ्रांज फर्डिनेंड की हत्या कारण नहीं, बल्कि चिंगारी थी.",
      example: "गठबंधनों के जाल ने बाल्कन का स्थानीय झगड़ा कुछ सप्ताहों में यूरोपीय युद्ध बना दिया.",
      practice: "दो दीर्घकालिक कारण और एक तात्कालिक चिंगारी बताएँ.",
    },
    "lit-review": {
      title: "साहित्य समीक्षा लिखना",
      explain: "साहित्य समीक्षा में मौजूदा शोध को विषय के अनुसार समूहित करते हैं, हर अध्ययन का निष्कर्ष बताते हैं और फिर वह अंतराल बताते हैं जो आपका काम भरता है. हर दावे के साथ वास्तविक स्रोत का संदर्भ दें.",
      example: "तीन अध्ययन कहते हैं कि अंतराल पर अभ्यास रटने से बेहतर है, पर किसी ने हिंदी माध्यम के कक्षा 9 के विद्यार्थियों पर परीक्षण नहीं किया.",
      practice: "दो अध्ययनों का सारांश देते हुए एक वाक्य में अंतराल बताएँ.",
    },
    "study-plan": {
      title: "अंतराल पर आधारित अध्ययन योजना",
      explain: "अंतराल पर दोहराव रटने से बेहतर काम करता है: एक दिन, तीन दिन और एक सप्ताह बाद विषय दोहराएँ और दोबारा पढ़ने के बजाय स्वयं की परीक्षा लें.",
      example: "दिन 1 सीखें, दिन 2 याद करें, दिन 4 अभ्यास, दिन 8 परीक्षा.",
      practice: "दो सप्ताह बाद परीक्षा हो तो चार दोहराव की तारीखें तय करें.",
    },
  },
};
