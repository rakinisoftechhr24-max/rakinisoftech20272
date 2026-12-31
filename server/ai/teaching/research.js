// Research level lessons. The verified pack records what is known about a concept,
// not the studies behind it, so this module separates three things explicitly:
// what the pack states (established), what the pack does not record (missing), and
// what could be studied next (proposals). Proposals are labelled as hypotheses and
// no paper, author, journal or DOI is ever generated.
const FRAMES = {
  en: {
    question: "Research question",
    established: "Established findings",
    methods: "Methods and evidence",
    limitations: "Limitations and threats to validity",
    gaps: "Open problems and gaps",
    directions: "Proposed research directions",
    hypotheses: "Hypotheses and experiments",
    assessment: "Assessment",
    references: "References",
    leadQuestion: "Research question about {topic} in {subject}.",
    leadEstablished: "Stated in the verified pack and treated as established:",
    leadMissing: "Not recorded in the verified pack:",
    leadMethods: "Evidence that would establish the claims above:",
    leadLimitations: "Known limitations recorded in the pack:",
    leadGaps: "Open problems that follow from the record:",
    leadDirections: "Proposed directions. These are hypotheses, not findings:",
    leadExperiments: "Proposed experiments. A design must be reviewed before any study:",
    leadAssessment: "Research-level tasks:",
    leadReferences: "Sources recorded in the pack:",
    none: "None recorded.",
    evidence: "controlled experiment, longitudinal cohort, bench measurement, formal derivation, simulation study, systematic review",
    unmeasured: "effect sizes, sample sizes, confidence intervals and replication status",
  },
  mr: {
    question: "संशोधन प्रश्न",
    established: "स्थापित निष्कर्ष",
    methods: "पद्धती आणि पुरावे",
    limitations: "मर्यादा आणि वैधतेवरील आक्षेप",
    gaps: "खुल्या समस्या आणि अंतर",
    directions: "प्रस्तावित संशोधन दिशा",
    hypotheses: "संकल्पना आणि प्रयोग",
    assessment: "मूल्यमापन",
    references: "संदर्भ",
    leadQuestion: "{subject} मधील {topic} याविषयीचा संशोधन प्रश्न.",
    leadEstablished: "पडताळलेल्या संग्रहात स्थापित म्हणून नोंदलेले:",
    leadMissing: "पडताळलेल्या संग्रहात नोंद नाही:",
    leadMethods: "वरील विधाने सिद्ध करण्यासाठी आवश्यक पुरावे:",
    leadLimitations: "संग्रहात नोंदलेल्या ज्ञात मर्यादा:",
    leadGaps: "नोंदीवरून दिसणाऱ्या खुल्या समस्या:",
    leadDirections: "प्रस्तावित दिशा. हे संकल्पना आहेत, निष्कर्ष नाहीत:",
    leadExperiments: "प्रस्तावित प्रयोग. कोणत्याही अभ्यासापूर्वी आराखड्याची तपासणी आवश्यक:",
    leadAssessment: "संशोधन स्तरावरील कामे:",
    leadReferences: "संग्रहातील संदर्भ:",
    none: "काहीही नोंदलेले नाही.",
    evidence: "नियंत्रित प्रयोग, दीर्घकालीन अभ्यास, प्रयोगशाळा मापन, गणिती सिद्धता, संगणकीय अनुकरण, पद्धतशीर आढावा",
    unmeasured: "परिणामाचा आकार, नमुना आकार, विश्वास अंतराल आणि पुनरावृत्ती स्थिती",
  },
  hi: {
    question: "शोध प्रश्न",
    established: "स्थापित निष्कर्ष",
    methods: "विधियाँ और प्रमाण",
    limitations: "सीमाएँ और वैधता संबंधी चुनौतियाँ",
    gaps: "खुली समस्याएँ और अंतराल",
    directions: "प्रस्तावित शोध दिशाएँ",
    hypotheses: "परिकल्पनाएँ और प्रयोग",
    assessment: "मूल्यांकन",
    references: "संदर्भ",
    leadQuestion: "{subject} में {topic} पर शोध प्रश्न.",
    leadEstablished: "सत्यापित संग्रह में स्थापित के रूप में दर्ज:",
    leadMissing: "सत्यापित संग्रह में दर्ज नहीं:",
    leadMethods: "ऊपर के दावों को सिद्ध करने के लिए आवश्यक प्रमाण:",
    leadLimitations: "संग्रह में दर्ज ज्ञात सीमाएँ:",
    leadGaps: "अभिलेख से उभरने वाली खुली समस्याएँ:",
    leadDirections: "प्रस्तावित दिशाएँ. ये परिकल्पनाएँ हैं, निष्कर्ष नहीं:",
    leadExperiments: "प्रस्तावित प्रयोग. किसी भी अध्ययन से पहले प्रारूप की समीक्षा आवश्यक:",
    leadAssessment: "शोध स्तर के कार्य:",
    leadReferences: "संग्रह में दर्ज स्रोत:",
    none: "कुछ भी दर्ज नहीं.",
    evidence: "नियंत्रित प्रयोग, दीर्घकालिक अध्ययन, प्रयोगशाला मापन, गणितीय सिद्धि, संगणकीय अनुकरण, व्यवस्थित समीक्षा",
    unmeasured: "प्रभाव का आकार, नमूना आकार, विश्वास अंतराल और पुनरावृत्ति की स्थिति",
  },
  te: {
    question: "పరిశోధన ప్రశ్న",
    established: "స్థిరపడిన ఫలితాలు",
    methods: "పద్ధతులు మరియు ఆధారాలు",
    limitations: "పరిమితులు మరియు చెల్లుబాటు సవాళ్లు",
    gaps: "తెరిచిన సమస్యలు మరియు అంతరాలు",
    directions: "ప్రతిపాదిత పరిశోధన దిశలు",
    hypotheses: "పరికల్పనలు మరియు ప్రయోగాలు",
    assessment: "మూల్యాంకనం",
    references: "సూచనలు",
    leadQuestion: "{subject} లో {topic} గురించిన పరిశోధన ప్రశ్న.",
    leadEstablished: "ధృవీకరించిన సంగ్రహంలో స్థిరపడినవిగా నమోదు చేయబడింది:",
    leadMissing: "ధృవీకరించిన సంగ్రహంలో నమోదు లేదు:",
    leadMethods: "పైన చెప్పిన విషయాలను నిరూపించడానికి అవసరమైన ఆధారాలు:",
    leadLimitations: "సంగ్రహంలో నమోదైన తెలిసిన పరిమితులు:",
    leadGaps: "నమోదు నుండి తెలిసే తెరిచిన సమస్యలు:",
    leadDirections: "ప్రతిపాదిత దిశలు. ఇవి పరికల్పనలు, ఫలితాలు కావు:",
    leadExperiments: "ప్రతిపాదిత ప్రయోగాలు. ఏ అధ్యయనానికైనా ముందు రూపకల్పన సమీక్ష అవసరం:",
    leadAssessment: "పరిశోధన స్థాయి పనులు:",
    leadReferences: "సంగ్రహంలో నమోదైన మూలాలు:",
    none: "ఏమీ నమోదు కాలేదు.",
    evidence: "నియంత్రిత ప్రయోగం, దీర్ఘకాలిక అధ్యయనం, ప్రయోగశాల కొలత, గణిత నిరూపణ, కంప్యూటర్ అనుకరణ, క్రమబద్ధ సమీక్ష",
    unmeasured: "ప్రభావ పరిమాణం, నమూనా పరిమాణం, విశ్వాస విరామాలు మరియు పునరావృత స్థితి",
  },
  ta: {
    question: "ஆய்வுக் கேள்வி",
    established: "நிலைபெற்ற முடிவுகள்",
    methods: "முறைகள் மற்றும் சான்றுகள்",
    limitations: "வரம்புகள் மற்றும் செல்லுபடியாகும் சவால்கள்",
    gaps: "திறந்த சிக்கல்கள் மற்றும் இடைவெளிகள்",
    directions: "முன்மொழியப்பட்ட ஆய்வுத் திசைகள்",
    hypotheses: "கருதுகோள்கள் மற்றும் பரிசோதனைகள்",
    assessment: "மதிப்பீடு",
    references: "மேற்கோள்கள்",
    leadQuestion: "{subject} இல் {topic} பற்றிய ஆய்வுக் கேள்வி.",
    leadEstablished: "சரிபார்க்கப்பட்ட தொகுப்பில் நிலைபெற்றதாகப் பதிவு:",
    leadMissing: "சரிபார்க்கப்பட்ட தொகுப்பில் பதிவு இல்லை:",
    leadMethods: "மேற்கூறிய கூற்றுகளை நிறுவத் தேவையான சான்றுகள்:",
    leadLimitations: "தொகுப்பில் பதிவான அறியப்பட்ட வரம்புகள்:",
    leadGaps: "பதிவிலிருந்து தெரியும் திறந்த சிக்கல்கள்:",
    leadDirections: "முன்மொழியப்பட்ட திசைகள். இவை கருதுகோள்கள், முடிவுகள் அல்ல:",
    leadExperiments: "முன்மொழியப்பட்ட பரிசோதனைகள். எந்த ஆய்வுக்கும் முன் வடிவமைப்பு மதிப்பாய்வு தேவை:",
    leadAssessment: "ஆய்வு நிலைப் பணிகள்:",
    leadReferences: "தொகுப்பில் பதிவான மூலங்கள்:",
    none: "எதுவும் பதிவாகவில்லை.",
    evidence: "கட்டுப்படுத்தப்பட்ட பரிசோதனை, நீண்டகால ஆய்வு, ஆய்வக அளவீடு, கணித நிறுவல், கணினி உருவகப்படுத்தல், முறையான மதிப்பாய்வு",
    unmeasured: "விளைவின் அளவு, மாதிரி அளவு, நம்பிக்கை இடைவெளிகள் மற்றும் மீள்செயல் நிலை",
  },
  kn: {
    question: "ಸಂಶೋಧನಾ ಪ್ರಶ್ನೆ",
    established: "ಸ್ಥಾಪಿತ ಫಲಿತಾಂಶಗಳು",
    methods: "ವಿಧಾನಗಳು ಮತ್ತು ಸಾಕ್ಷ್ಯ",
    limitations: "ಮಿತಿಗಳು ಮತ್ತು ಮಾನ್ಯತೆಯ ಸವಾಲುಗಳು",
    gaps: "ತೆರೆದ ಸಮಸ್ಯೆಗಳು ಮತ್ತು ಅಂತರಗಳು",
    directions: "ಪ್ರಸ್ತಾವಿತ ಸಂಶೋಧನಾ ದಿಕ್ಕುಗಳು",
    hypotheses: "ಕಲ್ಪನೆಗಳು ಮತ್ತು ಪ್ರಯೋಗಗಳು",
    assessment: "ಮೌಲ್ಯಮಾಪನ",
    references: "ಉಲ್ಲೇಖಗಳು",
    leadQuestion: "{subject} ನಲ್ಲಿ {topic} ಬಗ್ಗೆ ಸಂಶೋಧನಾ ಪ್ರಶ್ನೆ.",
    leadEstablished: "ಪರಿಶೀಲಿತ ಸಂಗ್ರಹದಲ್ಲಿ ಸ್ಥಾಪಿತವಾಗಿ ದಾಖಲಾಗಿದೆ:",
    leadMissing: "ಪರಿಶೀಲಿತ ಸಂಗ್ರಹದಲ್ಲಿ ದಾಖಲಾಗಿಲ್ಲ:",
    leadMethods: "ಮೇಲಿನ ಹೇಳಿಕೆಗಳನ್ನು ಸಾಬೀತುಪಡಿಸಲು ಬೇಕಾದ ಸಾಕ್ಷ್ಯ:",
    leadLimitations: "ಸಂಗ್ರಹದಲ್ಲಿ ದಾಖಲಾದ ತಿಳಿದ ಮಿತಿಗಳು:",
    leadGaps: "ದಾಖಲೆಯಿಂದ ಕಂಡುಬರುವ ತೆರೆದ ಸಮಸ್ಯೆಗಳು:",
    leadDirections: "ಪ್ರಸ್ತಾವಿತ ದಿಕ್ಕುಗಳು. ಇವು ಕಲ್ಪನೆಗಳು, ಫಲಿತಾಂಶಗಳಲ್ಲ:",
    leadExperiments: "ಪ್ರಸ್ತಾವಿತ ಪ್ರಯೋಗಗಳು. ಯಾವುದೇ ಅಧ್ಯಯನಕ್ಕೂ ಮೊದಲು ವಿನ್ಯಾಸ ಪರಿಶೀಲನೆ ಅಗತ್ಯ:",
    leadAssessment: "ಸಂಶೋಧನಾ ಮಟ್ಟದ ಕೆಲಸಗಳು:",
    leadReferences: "ಸಂಗ್ರಹದಲ್ಲಿ ದಾಖಲಾದ ಮೂಲಗಳು:",
    none: "ಏನೂ ದಾಖಲಾಗಿಲ್ಲ.",
    evidence: "ನಿಯಂತ್ರಿತ ಪ್ರಯೋಗ, ದೀರ್ಘಕಾಲದ ಅಧ್ಯಯನ, ಪ್ರಯೋಗಾಲಯ ಮಾಪನ, ಗಣಿತೀಯ ಸಾಧನೆ, ಸಂಗಣಕ ಅನುಕರಣೆ, ವ್ಯವಸ್ಥಿತ ಪರಿಶೀಲನೆ",
    unmeasured: "ಪರಿಣಾಮದ ಗಾತ್ರ, ಮಾದರಿ ಗಾತ್ರ, ವಿಶ್ವಾಸ ಮಧ್ಯಂತರಗಳು ಮತ್ತು ಪುನರಾವರ್ತನೆ ಸ್ಥಿತಿ",
  },
  gu: {
    question: "સંશોધન પ્રશ્ન",
    established: "સ્થાપિત તારણો",
    methods: "પદ્ધતિઓ અને પુરાવા",
    limitations: "મર્યાદાઓ અને માન્યતાના પડકારો",
    gaps: "ખુલ્લી સમસ્યાઓ અને અંતરાલ",
    directions: "પ્રસ્તાવિત સંશોધન દિશાઓ",
    hypotheses: "પરિકલ્પનાઓ અને પ્રયોગો",
    assessment: "મૂલ્યાંકન",
    references: "સંદર્ભો",
    leadQuestion: "{subject} માં {topic} વિશેનો સંશોધન પ્રશ્ન.",
    leadEstablished: "ચકાસાયેલા સંગ્રહમાં સ્થાપિત તરીકે નોંધાયેલ:",
    leadMissing: "ચકાસાયેલા સંગ્રહમાં નોંધ નથી:",
    leadMethods: "ઉપરના દાવાઓ સાબિત કરવા માટે જરૂરી પુરાવા:",
    leadLimitations: "સંગ્રહમાં નોંધાયેલી જાણીતી મર્યાદાઓ:",
    leadGaps: "નોંધ પરથી દેખાતી ખુલ્લી સમસ્યાઓ:",
    leadDirections: "પ્રસ્તાવિત દિશાઓ. આ પરિકલ્પનાઓ છે, તારણો નહીં:",
    leadExperiments: "પ્રસ્તાવિત પ્રયોગો. કોઈપણ અભ્યાસ પહેલાં રૂપરેખાની સમીક્ષા જરૂરી:",
    leadAssessment: "સંશોધન સ્તરની કામગીરી:",
    leadReferences: "સંગ્રહમાં નોંધાયેલા સ્રોત:",
    none: "કંઈ નોંધાયું નથી.",
    evidence: "નિયંત્રિત પ્રયોગ, લાંબા ગાળાનો અભ્યાસ, પ્રયોગશાળા માપન, ગાણિતિક સિદ્ધિ, સંગણક અનુકરણ, વ્યવસ્થિત સમીક્ષા",
    unmeasured: "અસરનું પ્રમાણ, નમૂનાનું આકાર, વિશ્વાસ અંતરાલ અને પુનરાવર્તન સ્થિતિ",
  },
  pa: {
    question: "ਖੋਜ ਸਵਾਲ",
    established: "ਸਥਾਪਿਤ ਨਤੀਜੇ",
    methods: "ਢੰਗ ਅਤੇ ਸਬੂਤ",
    limitations: "ਸੀਮਾਵਾਂ ਅਤੇ ਵੈਧਤਾ ਦੀਆਂ ਚੁਣੌਤੀਆਂ",
    gaps: "ਖੁੱਲ੍ਹੀਆਂ ਸਮੱਸਿਆਵਾਂ ਅਤੇ ਖਾਲੀ ਥਾਂਵਾਂ",
    directions: "ਪ੍ਰਸਤਾਵਿਤ ਖੋਜ ਦਿਸ਼ਾਵਾਂ",
    hypotheses: "ਪਰਿਕਲਪਨਾਵਾਂ ਅਤੇ ਪ੍ਰਯੋਗ",
    assessment: "ਮੁਲਾਂਕਣ",
    references: "ਹਵਾਲੇ",
    leadQuestion: "{subject} ਵਿੱਚ {topic} ਬਾਰੇ ਖੋਜ ਸਵਾਲ.",
    leadEstablished: "ਪੜਤਾਲ ਕੀਤੇ ਸੰਗ੍ਰਹਿ ਵਿੱਚ ਸਥਾਪਿਤ ਵਜੋਂ ਦਰਜ:",
    leadMissing: "ਪੜਤਾਲ ਕੀਤੇ ਸੰਗ੍ਰਹਿ ਵਿੱਚ ਦਰਜ ਨਹੀਂ:",
    leadMethods: "ਉੱਪਰਲੇ ਦਾਅਵਿਆਂ ਨੂੰ ਸਾਬਤ ਕਰਨ ਲਈ ਲੋੜੀਂਦੇ ਸਬੂਤ:",
    leadLimitations: "ਸੰਗ੍ਰਹਿ ਵਿੱਚ ਦਰਜ ਜਾਣੀਆਂ ਸੀਮਾਵਾਂ:",
    leadGaps: "ਦਰਜ ਤੋਂ ਦਿਸਣ ਵਾਲੀਆਂ ਖੁੱਲ੍ਹੀਆਂ ਸਮੱਸਿਆਵਾਂ:",
    leadDirections: "ਪ੍ਰਸਤਾਵਿਤ ਦਿਸ਼ਾਵਾਂ. ਇਹ ਪਰਿਕਲਪਨਾਵਾਂ ਹਨ, ਨਤੀਜੇ ਨਹੀਂ:",
    leadExperiments: "ਪ੍ਰਸਤਾਵਿਤ ਪ੍ਰਯੋਗ. ਕਿਸੇ ਵੀ ਅਧਿਐਨ ਤੋਂ ਪਹਿਲਾਂ ਡਿਜ਼ਾਈਨ ਦੀ ਸਮੀਖਿਆ ਲਾਜ਼ਮੀ:",
    leadAssessment: "ਖੋਜ ਪੱਧਰ ਦੇ ਕੰਮ:",
    leadReferences: "ਸੰਗ੍ਰਹਿ ਵਿੱਚ ਦਰਜ ਸਰੋਤ:",
    none: "ਕੁਝ ਵੀ ਦਰਜ ਨਹੀਂ.",
    evidence: "ਨਿਯੰਤਰਿਤ ਪ੍ਰਯੋਗ, ਲੰਮੇ ਸਮੇਂ ਦਾ ਅਧਿਐਨ, ਪ੍ਰਯੋਗਸ਼ਾਲਾ ਮਾਪ, ਗਣਿਤਕ ਸਿੱਧੀ, ਕੰਪਿਊਟਰ ਅਨੁਕਰਣ, ਵਿਵਸਥਿਤ ਸਮੀਖਿਆ",
    unmeasured: "ਅਸਰ ਦਾ ਆਕਾਰ, ਨਮੂਨੇ ਦਾ ਆਕਾਰ, ਭਰੋਸਾ ਅੰਤਰਾਲ ਅਤੇ ਦੁਹਰਾਉ ਦੀ ਸਥਿਤੀ",
  },
  bn: {
    question: "গবেষণা প্রশ্ন",
    established: "প্রতিষ্ঠিত ফলাফল",
    methods: "পদ্ধতি ও প্রমাণ",
    limitations: "সীমাবদ্ধতা ও বৈধতার চ্যালেঞ্জ",
    gaps: "উন্মুক্ত সমস্যা ও ফাঁক",
    directions: "প্রস্তাবিত গবেষণার দিক",
    hypotheses: "অনুমান ও পরীক্ষা",
    assessment: "মূল্যায়ন",
    references: "তথ্যসূত্র",
    leadQuestion: "{subject} এ {topic} নিয়ে গবেষণা প্রশ্ন.",
    leadEstablished: "যাচাইকৃত সংগ্রহে প্রতিষ্ঠিত হিসেবে নথিভুক্ত:",
    leadMissing: "যাচাইকৃত সংগ্রহে নথিভুক্ত নয়:",
    leadMethods: "উপরের দাবিগুলো প্রমাণ করতে প্রয়োজনীয় প্রমাণ:",
    leadLimitations: "সংগ্রহে নথিভুক্ত জানা সীমাবদ্ধতা:",
    leadGaps: "নথি থেকে দেখা উন্মুক্ত সমস্যা:",
    leadDirections: "প্রস্তাবিত দিক. এগুলো অনুমান, ফলাফল নয়:",
    leadExperiments: "প্রস্তাবিত পরীক্ষা. যেকোনো গবেষণার আগে নকশা পর্যালোচনা আবশ্যক:",
    leadAssessment: "গবেষণা পর্যায়ের কাজ:",
    leadReferences: "সংগ্রহে নথিভুক্ত উৎস:",
    none: "কিছুই নথিভুক্ত নয়.",
    evidence: "নিয়ন্ত্রিত পরীক্ষা, দীর্ঘমেয়াদি গবেষণা, পরীক্ষাগার পরিমাপ, গাণিতিক প্রমাণ, কম্পিউটার সিমুলেশন, পদ্ধতিগত পর্যালোচনা",
    unmeasured: "প্রভাবের মাত্রা, নমুনার আকার, আস্থা ব্যবধান এবং পুনরাবৃত্তির অবস্থা",
  },
};

export function researchFrames(language) {
  return FRAMES[language] || FRAMES.en;
}

function bulletList(items) {
  return items.map((line) => `- ${line}`).join("\n");
}

function proposalsFor({ topic, subject, level }) {
  const name = topic || "the concept";
  return [
    `Measure ${name} directly in ${subject} classrooms and report effect sizes with confidence intervals.`,
    `Compare two teaching sequences for ${name} under a controlled design and pre-register the outcome measure.`,
    `Test the boundary conditions of ${name}: at which prior-knowledge level, language and class size does the method stop working?`,
  ];
}

export function researchLesson({ subject = "general", topic = "", knowledge = null, language = "en", level = null } = {}) {
  const f = researchFrames(language);
  const name = knowledge?.title || topic || "this concept";
  const sections = [];
  const gaps = [];

  sections.push({
    key: "question",
    title: f.question,
    body: [
      f.leadQuestion.replace("{topic}", name).replace("{subject}", subject),
      "",
      `> ${name} — ${subject}${level?.label ? ` · ${level.label}` : ""}`,
      "",
      knowledge
        ? `The verified pack records a summary, ${(knowledge.definitions || []).length} definition(s), ${(knowledge.steps || []).length} method step(s) and ${(knowledge.formulas || []).length} formula(s) for this concept. It does not record the studies those statements came from.`
        : f.leadMissing,
    ].join("\n"),
    source: knowledge ? "knowledge" : "gap",
  });
  if (!knowledge) gaps.push("a verified entry for this concept");

  const established = [];
  if (knowledge?.summary) established.push(knowledge.summary);
  for (const line of (knowledge?.definitions || []).slice(0, 3)) established.push(line);
  if (knowledge?.formulas?.length) established.push(`Formulas as recorded: ${knowledge.formulas.map((formula) => `$${formula.latex}$`).join(", ")}.`);
  sections.push({
    key: "established",
    title: f.established,
    body: established.length
      ? [f.leadEstablished, "", bulletList(established)].join("\n")
      : `${f.leadMissing}\n\n${f.none}`,
    source: established.length ? "knowledge" : "gap",
  });
  if (!established.length) gaps.push("established findings");

  sections.push({
    key: "methods",
    title: f.methods,
    body: [
      f.leadMethods,
      "",
      bulletList([f.evidence, "a replication on an independent sample", "a negative control that the claimed mechanism cannot explain"]),
      "",
      "**Search strategy for a real literature pass.** Query an indexed database (Scopus, Web of Science, ERIC or PubMed, whichever covers the field) with the concept name plus the subject and the outcome of interest; record the date of the search, the query string, and the inclusion and exclusion rules before reading. Two reviewers screen the titles independently, then the full texts, and disagreements are resolved against the written rule rather than by discussion alone. This is the procedure the system would follow if a retrieval source were connected; no retrieval is connected in this deployment, so no paper is cited.",
      "",
      "**Reporting standard.** Effect size with a confidence interval, the sample, the design, and the pre-registered outcome. A result without those four is a claim that cannot be checked.",
      "",
      `${f.leadMissing} ${f.unmeasured}. A claim without that record stays a textbook statement, not a measured finding.`,
    ].join("\n"),
    source: "generated",
  });

  sections.push({
    key: "limitations",
    title: f.limitations,
    body: knowledge?.pitfalls?.length
      ? [f.leadLimitations, "", bulletList(knowledge.pitfalls.slice(0, 3)), "", `Threats to validity depend on the study design, which the pack does not record.`].join("\n")
      : `${f.leadMissing}\n\nThreats to validity depend on a study design the pack does not record.`,
    source: knowledge?.pitfalls?.length ? "knowledge" : "gap",
  });

  const gapLines = [];
  if (!knowledge) gapLines.push("No verified entry for this concept exists yet, so no empirical claim is made here.");
  if (knowledge && !knowledge.sources?.length) gapLines.push("The pack records no source for this entry, so its provenance cannot be checked from inside the system.");
  if (knowledge && !knowledge.worked) gapLines.push("No worked quantitative example is recorded, so measured performance is unknown.");
  gapLines.push(`Open question: how ${name} behaves outside the recorded conditions (other boards, languages, class sizes) is not recorded.`);
  sections.push({
    key: "gaps",
    title: f.gaps,
    body: [f.leadGaps, "", bulletList(gapLines)].join("\n"),
    source: "generated",
  });

  sections.push({
    key: "directions",
    title: f.directions,
    body: [f.leadDirections, "", bulletList(proposalsFor({ topic: name, subject, level }))].join("\n"),
    source: "generated",
  });

  sections.push({
    key: "hypotheses",
    title: f.hypotheses,
    body: [
      f.leadExperiments,
      "",
      bulletList([
        `H1: students taught ${name} with the recorded method score higher on a delayed post-test than students taught with a lecture-only control.`,
        `H2: the advantage in H1 shrinks as prior knowledge rises, which would show a boundary condition rather than a general effect.`,
      ]),
      "",
      bulletList([
        "Design: two-arm, pre-registered, randomised by class section.",
        "Measures: delayed post-test score, transfer item score, time on task.",
        "Analysis: mixed-effects model with class as a random intercept; report effect size and interval.",
        "Stop rule and sample size fixed before data collection.",
        "Threats to validity to write down in advance: contamination between sections, teacher effect, attrition, and the test's own alignment with the method.",
        "Reporting: pre-registration link, anonymised data, analysis script, and a plain-language summary for the institution.",
      ]),
      "",
      `These are proposals. No study has been run in this system and no result is claimed.`,
    ].join("\n"),
    source: "generated",
  });

  const assessment = [
    `Critique the recorded summary of ${name}: which sentence is a finding, which is a definition, and which would need a citation?`,
    `Design an experiment that could falsify one claim in the pack, and name the measurement you would trust.`,
    `State one condition under which the recorded method should fail, and how you would detect that failure.`,
  ];
  sections.push({
    key: "assessment",
    title: f.assessment,
    body: [f.leadAssessment, "", assessment.map((line, index) => `${index + 1}. ${line}`).join("\n")].join("\n"),
    source: "generated",
  });

  const references = (knowledge?.sources || []).map((source) => `${source.title}${source.page ? `, p. ${source.page}` : ""}`);
  sections.push({
    key: "references",
    title: f.references,
    body: references.length
      ? [f.leadReferences, "", bulletList(references), "", "Only sources recorded in the pack are listed. No citation is generated."].join("\n")
      : [f.leadReferences, "", f.none, "", "No citation is generated when no source is recorded."].join("\n"),
    source: references.length ? "knowledge" : "gap",
  });

  return { sections, gaps };
}
