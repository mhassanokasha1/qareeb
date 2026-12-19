/* Qareeb — Arabic/English. Names of places and doctors stay in Arabic because
   they come from the provider sheet; everything the site itself says is here. */
(function () {
  var AREA_EN = {
    '6 أكتوبر':'6th of October','أطفيح':'Atfih','أوسيم':'Ausim','إمبابة':'Imbaba','ارض اللواء':'Ard El Lewa',
    'الأميرية':'El Amiriya','البدرشين':'El Badrashein','البراجيل':'El Baragil','التبين':'El Tebbin','التجمع الأول':'First Settlement',
    'التجمع الثالث':'Third Settlement','التجمع الخامس':'Fifth Settlement','التحرير':'El Tahrir','الجزيرة':'El Gezira','الجمالية':'El Gamaliya',
    'الجيزة':'Giza','الجيزة الجديدة':'New Giza','الحرفيين':'El Harfeeyeen','الحسين':'El Hussein','الحلمية':'El Halmeya',
    'الحوامدية':'El Hawamdeya','الخلفاوي':'El Khalfawy','الخليفة':'El Khalifa','الداون تاون':'Downtown','الدراسة':'El Derasa',
    'الدرب الأحمر':'El Darb El Ahmar','الدقي':'Dokki','الدمرداش':'El Demerdash','الرحاب':'Rehab','الزاوية الحمراء':'Zawya El Hamra',
    'الزمالك':'Zamalek','الزيتون':'El Zaytoun','السواح':'El Sawah','السيدة زينب':'El Sayeda Zeinab','السيدة نفيسة':'El Sayeda Nafisa',
    'الشرابية':'El Sharabiya','الشروق':'El Shorouk','الشيخ زايد':'Sheikh Zayed','الصف':'El Saff','الضاهر':'El Daher',
    'الظاهر':'El Zaher','الظاهرية':'El Zaheriya','العباسية':'Abbasiya','العبور':'El Obour','العجوزة':'Agouza',
    'العمرانية':'Omraniya','العمرانية الغربية':'West Omraniya','العياط':'El Ayyat','الفسطاط':'Fustat','الفلكي':'El Falaki',
    'القصر العيني':'Kasr El Aini','المرج':'El Marg','المستقبل':'El Mostakbal','المطرية':'El Matareya','المعادي':'Maadi',
    'المعصرة':'El Masara','المقطم':'Mokattam','الملك الصالح':'El Malek El Saleh','المناشي':'El Manashi','المنصورية':'El Mansouria',
    'المنيب':'El Mounib','المنيل':'Manial','المهندسين':'Mohandessin','النزهة الجديدة':'New Nozha','النزهه2':'Nozha 2',
    'الهرم':'Haram','الوراق':'El Warraq','باب الشعرية':'Bab El Shaariya','باب اللوق':'Bab El Louk','بشتيل':'Bashtil',
    'بولاق الدكرور':'Boulaq El Dakrour','جاردن سيتي':'Garden City','جسر السويس':'Gesr El Suez','حدائق أكتوبر':'Hadayek October',
    'حدائق الأهرام':'Hadayek El Ahram','حدائق القبة':'Hadayek El Kobba','حلمية الزيتون':'Helmeyet El Zaytoun','حلوان':'Helwan',
    'دار السلام':'Dar El Salam','رمسيس':'Ramses','روض الفرج':'Rod El Farag','زهراء المعادى':'Zahraa El Maadi','سراي القبة':'Saray El Kobba',
    'شبرا':'Shubra','شيراتون':'Sheraton','صفط اللبن':'Saft El Laban','طره البلد':'Tora El Balad','طريق السخنة':'Sokhna Road',
    'طريق مصر إسماعيلية':'Cairo-Ismailia Road','عابدين':'Abdeen','عزبة النخل':'Ezbet El Nakhl','عين شمس':'Ain Shams','غمرة':'Ghamra',
    'فيصل':'Faisal','كرداسة':'Kerdasa','كفر العلو':'Kafr El Elw','كوبري القبة':'Kobri El Kobba','كورنيش النيل':'Nile Corniche',
    'مؤسسة الزكاة':'Moassaset El Zakat','مدينة 15 مايو':'15th of May City','مدينة السلام':'El Salam City','مدينة بدر':'Badr City',
    'مدينة نصر':'Nasr City','مدينتي':'Madinaty','مساكن شيراتون':'Sheraton Residences','مسطرد':'Mostorod','مصر الجديدة':'Heliopolis',
    'مصر القديمة':'Old Cairo','منشأة القناطر':'Manshaat El Qanater','منشأة ناصر':'Manshiyat Naser','ميت عقبة':'Mit Okba',
    'ميدان الجيزة':'Giza Square','نكلة':'Nekla','نيو جيزة':'New Giza','وسط البلد':'Downtown Cairo'
  };
  var SPEC_EN = {
    'أسنان / علاج طبيعى و إعادة تأهيل':'Dentistry / Physiotherapy & Rehabilitation','أشعة':'Radiology','أشعة وتحاليل':'Radiology & Labs',
    'أطفال':'Pediatrics','أطفال وباطنة':'Pediatrics & Internal Medicine','أطفال وجراحة أطفال':'Pediatrics & Pediatric Surgery',
    'أطفال وحديثي الولادة':'Pediatrics & Neonatology','أنف وأذن وحنجرة':'ENT','أورام':'Oncology','أوردة و شرايين':'Vascular',
    'العلاج الطبيعى والتأهيلى وعلاج الروماتيزم':'Physiotherapy, Rehabilitation & Rheumatology','باطنة':'Internal Medicine',
    'باطنة وأمراض دم':'Internal Medicine & Hematology','باطنة وجهاز هضمي وكبد ومناظير':'Internal Medicine, Gastroenterology & Endoscopy',
    'باطنة وجهاز هضمي ومناظير':'Internal Medicine, Gastroenterology & Endoscopy','باطنة وسكر وكلى':'Internal Medicine, Diabetes & Kidney',
    'باطنة وغدد صماء وسكر':'Internal Medicine, Endocrinology & Diabetes','باطنة وكلى':'Internal Medicine & Kidney',
    'باطنة ومسالك بولية':'Internal Medicine & Urology','بصريات':'Optics','تحاليل طبية':'Medical Labs',
    'جراحة الأوعية الدموية':'Vascular Surgery','جراحة عامة':'General Surgery','جراحة عامة وأورام':'General Surgery & Oncology',
    'جراحة عامة وأورام ومناظير':'General Surgery, Oncology & Endoscopy','جراحة عامة وجراحة أورام':'General & Oncology Surgery',
    'جراحة عامة وجراحة مناظير':'General & Laparoscopic Surgery','جراحة عامة ومناظير':'General & Laparoscopic Surgery',
    'جراحة عظام':'Orthopedic Surgery','جراحة عظام وإعادة تأهيل':'Orthopedic Surgery & Rehabilitation',
    'جراحة عظام وعمود فقري':'Orthopedics & Spine Surgery','جراحة عظام وكسور ومناظير المفاصل':'Orthopedics, Fractures & Joint Arthroscopy',
    'جراحة عظام ومفاصل':'Orthopedics & Joints','جراحة قلب وصدر':'Cardiothoracic Surgery',
    'جراحة كلى ومسالك بولية':'Kidney & Urology Surgery','جراحة مخ وأعصاب':'Neurosurgery',
    'جراحة مخ وأعصاب وعمود فقري':'Neurosurgery & Spine','جلدية وتناسلية':'Dermatology & Venereology',
    'جهاز هضمي وكبد':'Gastroenterology & Liver','خدمات أشعة أسنان':'Dental Radiology',
    'رعاية مركزة و قسطرة':'Intensive Care & Catheterization','روماتيزم وعمود فقري وطب تأهيلي':'Rheumatology, Spine & Rehabilitation',
    'روماتيزم ومفاصل':'Rheumatology & Joints','سمعيات':'Audiology','صدرية':'Chest','صيدلية':'Pharmacy',
    'طب وجراحة الفم والأسنان':'Oral & Dental Medicine','طب وجراحة الفم والأسنان وعلاج طبيعي':'Dentistry & Physiotherapy',
    'عظام':'Orthopedics','عظام وعلاج طبيعي':'Orthopedics & Physiotherapy','عظام وعمود فقري':'Orthopedics & Spine',
    'عظام وعمود فقري وإصابات الملاعب':'Orthopedics, Spine & Sports Injuries','عظام وعمود فقري وعلاج آلام':'Orthopedics, Spine & Pain Management',
    'علاج أمراض الشرج و المستقيم و الجراحة العامة':'Proctology & General Surgery','علاج دوالي الساقين':'Varicose Veins Treatment',
    'علاج طبيعي':'Physiotherapy','عمود فقري ومفاصل وأعصاب':'Spine, Joints & Nerves','عيون':'Ophthalmology','قلب':'Cardiology',
    'قلب وأوعية دموية':'Cardiology & Vascular','قلب وصدر وأوعية دموية':'Cardiology, Chest & Vascular','قلب وقسطرة':'Cardiology & Catheterization',
    'كلى وغسيل كلوي':'Kidney & Dialysis','متعدد التخصصات':'Multidisciplinary','مخ و أعصاب و عظام':'Neurology & Orthopedics',
    'مخ وأعصاب':'Neurology','مخ وأعصاب وطب النوم':'Neurology & Sleep Medicine','مخ وأعصاب وطب نفسي':'Neurology & Psychiatry',
    'مخ وأعصاب وعمود فقري':'Neurology & Spine','مسالك بولية':'Urology','مستشفيات':'Hospitals','نسا وتوليد':'Obstetrics & Gynecology',
    'نسا وتوليد - جراحة عامة - أنف وأذن وحنجرة ( داخلى فقط )':'OB-GYN, General Surgery & ENT (inpatient only)',
    'نسا وتوليد وأطفال':'OB-GYN & Pediatrics','نسا وتوليد وعقم':'OB-GYN & Fertility',
    'نسا وتوليد/أطفال/جراحة عامة و مناظير جراحية':'OB-GYN, Pediatrics, General & Laparoscopic Surgery'
  };
  var TYPE_EN = {
    'مستشفى':'Hospital','عيادة':'Clinic','تحاليل':'Labs','صيدلية':'Pharmacy','أسنان':'Dentist',
    'بصريات':'Optics','علاج طبيعي':'Physiotherapy','أشعة':'Radiology','مرفق طبي':'Medical facility'
  };
  var SVC_EN = {'عيادات خارجية':'Outpatient','طوارئ':'Emergency','علاج داخلي':'Inpatient','أجهزة سمعيات':'Hearing aids'};
  var UI_EN = {
    'بحث':'Search','الأقرب ليا':'Near me','المحفوظات':'Saved','طوارئ':'Emergency',
    'دليل طبي لشبكة نكست كير':'A medical directory for the NextCare network','في القاهرة والجيزة':'in Cairo and Giza',
    'أطباء ومستشفيات وصيدليات ومعامل وأسنان وبصريات وعلاج طبيعي، في مكان واحد — ببلاش ومن غير تسجيل.':
      'Doctors, hospitals, pharmacies, labs, dentists, optics and physiotherapy — in one place, free and with no sign-up.',
    'مكان في القاهرة والجيزة':'places in Cairo and Giza','مكان':'places',
    'اسم الدكتور أو التخصص أو المنطقة أو رقم التليفون':'Doctor, specialty, area or phone',
    'كل الأنواع':'All types','كل المناطق':'All areas','أي مسافة':'Any distance','أقرب ١ كم':'Within 1 km',
    'أقرب ٣ كم':'Within 3 km','أقرب ٥ كم':'Within 5 km','أقرب ١٠ كم':'Within 10 km',
    'الأقرب':'Nearest','الأبجدي':'A-Z','أبجدي':'A-Z','الأكثر أرقام':'Most phones',
    'التغطية بتبقى حسب سياسة التأمين بتاعتك، واتأكد من المكان قبل ما تروح.':
      'Coverage depends on your own insurance policy — confirm the place before you go.',
    'نتيجة':'results','نتائج':'results','مكان · بنكمّل التحميل':'places · still loading','بنكمّل التحميل':'still loading',
    'شارك الموقع':'Share the site',
    'امسح الكود بكاميرا الموبايل، أو ابعت اللينك لحد يحب يحفظ الدليل.':'Scan the code with your phone camera, or send the link to someone who wants to keep the directory.',
    'ثبّت التطبيق':'Install the app',
    'انسخ الرابط':'Copy the link',
    'كود QR لموقع قريب':'QR code for Qareeb',
    'اللينك اتنسخ':'Link copied',
    'مش قادر أنسخ اللينك — اختار اللينك بايدك':'Could not copy the link — select it yourself',
    'عرض المزيد':'Show more','شارك':'Share','فيه حد محتاج مكان قريب؟':'Know someone who needs a place nearby?',
    'ابعتله الدليل — ممكن يكون هو اللي بيدور على دكتور دلوقتي ومش عارف يبدأ منين.':
      'Send them the directory — they may be looking for a doctor right now and not know where to start.',
    'ابعت الدليل':'Send the directory','اتصال':'Call','معلومات':'Details','الرقم مش متاح':'No number',
    'العنوان مش متاح على الخريطة':'Address not available on the map','على الشارع':'On the street','تقريبي':'approx.',
    'مافيش نتائج':'No results','مش لاقيين نتائج':'No results','جرّب اسم تاني، أو غيّر النوع أو المنطقة.':
      'Try another name, or change the type or area.','جرّب تاني':'Try again','التحميل مش مكتمل':'Loading did not finish',
    'النت ضعيف أو السيرفر مش رادّ.':'Your connection is weak or the server is not responding.','بيتحمّل…':'Loading…',
    'العنوان':'Address','التخصص':'Specialty','الخدمات':'Services','الإيميل':'Email','الموقع':'Website',
    'التغطية':'Coverage','الشبكة':'Network','افتح على الخرايط':'Open on the map','اتصل':'Call',
    'ابعت المكان لحد يعرفه':'Send this place to someone','تفاصيل الشيت':'Sheet details',
    'نعم':'Yes','لا':'No','رئيسي':'Main','فرع':'Branch',
    'حدّد مكانك':'Set your location','مش عارف أحدد مكاني؟ اختار منطقتك':'Can’t share your location? Pick your area',
    'منطقتك':'Your area','اختار منطقة…':'Pick an area…','اختار منطقتك':'Pick your area',
    'اضغط الزرار ووافق على إذن الموقع، ونرتّب لك الأقرب الأول.':'Tap the button and allow location, and we will put the nearest first.',
    'مكانك الحالي':'Your current location','بنجيب مكانك…':'Getting your location…',
    'أقرب مستشفيات وصيدليات ليك، ورقم الإسعاف في أول الشاشة. الأرقام والمواقع من دليل مقدمي الخدمة.':
      'The nearest hospitals and pharmacies, with the ambulance number at the top. Numbers and locations come from the provider directory.',
    'الإسعاف مجاني ويعمل 24 ساعة':'Ambulance is free and runs 24 hours','إسعاف':'Ambulance','شرطة':'Police','مطافئ':'Fire',
    'مطافئ':'Fire','مياه':'Water','غاز':'Gas','كهرباء':'Electricity',
    'أو اختار منطقتك':'Or pick your area','أقرب 5':'Nearest 5','أقرب 12':'Nearest 12',
    'الترتيب على المسافة جوه كل حالة، والحالة من نظام نكست كير.':'Ordered by distance within each status; status comes from the NextCare system.',
    'مرتب بالمسافة الحقيقية. العلامة ≈ معناها إن إحداثيات المكان على مستوى الحي مش الشارع، فالمسافة تقريبية.':
      'Sorted by real distance. The ≈ sign means the place is located at district level, not the exact street, so the distance is approximate.',
    'الترتيب من مركز منطقة':'Ordered from the centre of area','لو فعّلت إذن الموقع، الترتيب هيبقى من مكانك بالظبط.':
      'Allow location and the order will be from exactly where you are.',
    'شوف كل المستشفيات القريبة':'See all nearby hospitals','شوف كل الصيدليات القريبة':'See all nearby pharmacies',
    'مفضلة':'Favourite','محفوظ في مفضلتي':'Saved to favourites','أضف إلى مفضلتي':'Add to favourites',
    'مفضلتي':'Saved','من':'of','مستشفى في الدليل':'hospitals in the directory','صيدلية في الدليل':'pharmacies in the directory',
    'أقرب':'Nearest','الأنسب':'Best match','≈ موقع تقريبي':'≈ approximate location','خط ساخن':'Hotline','نتيجة من':'of',
'مفيش نتايج في حدود {r} كم — دي أقرب النتايج في {a}، والمسافات تقريبية على مستوى المنطقة.':'Nothing within {r} km — these are the nearest places in {a}, and the distances are approximate at area level.',
'مش عارفين مكانك، فمش هنقدر نفلتر بالمسافة. اختار منطقتك من فوق، أو فعّل إذن الموقع.':'We do not know your location, so we cannot filter by distance. Pick your area above, or allow location.','العنوان مش متاح':'Address not available',
'شكلك تقصد:':'You probably mean:',
'الإنترنت مش متاح دلوقتي — بنعرض البيانات المحفوظة على جهازك.':'No internet right now — showing the copy saved on your device.','نتيجة':'results','{n} نتيجة من {m}':'{n} of {m} results',
'البحث بيدوّر في الدليل كله ({n} مكان)، مش في الجزء اللي نزل بس.':'The search covers the whole directory ({n} places), not only the part that has arrived.',
'بيتحمّل… {a} من {b}':'Loading… {a} of {b}',
'التحميل مش مكتمل':'The download did not finish',
'النت ضعيف أو السيرفر مش رادّ.':'Your connection is weak or the server is not answering.',
'جرّب تاني':'Try again',
'مش لاقيين نتائج':'No results',
'جرّب اسم تاني، أو غيّر النوع أو المنطقة.':'Try another name, or change the type or the area.',
'منهم {n} مراكز أشعة وتحاليل، بتظهر كمان تحت «تحاليل»':'{n} of them are radiology and lab centres, also listed under Labs',
'التحميل اتقطع — {a} من {b}. افتح الصفحة تاني.':'The download stopped — {a} of {b}. Reload the page.',
'بنكمّل تحميل الدليل… {a} من {b}':'Still loading the directory… {a} of {b}',
'بنكمّل التحميل':'still loading',
'التحميل اتقطع':'the download stopped',
'مكان':'places','كل مناطق':'All areas of',
'إحنا شايفين إنك قريب من':'You look close to',
'منطقة تانية':'Another area',
'بنعرض لك أقرب الأماكن في':'Showing the nearest places in',
'غيّر المنطقة':'Change area',
'أماكن في نفس المنطقة التقريبية':'places in the same approximate area',
'≈ أماكن في نفس المنطقة التقريبية':'≈ places in the same approximate area',
'بنستخدم مكانك دلوقتي ونجيب أقرب الأماكن بالمسافة، مع زرار اتصال في كل واحد.':'We use your location to bring the nearest places by distance, with a call button on each one.',
'الترتيب من مركز منطقة {a} — كل المسافات تقريبية. فعّل إذن الموقع عشان نرتّب من مكانك بالظبط.':'Ordered from the centre of {a} — every distance is approximate. Allow location and we will rank from where you actually are.',
'{n} مكان — مرتب من مركز {a} (تقريبي)':'{n} places — ordered from the centre of {a} (approximate)',
'مكان مرتب بالأقرب من مكانك':'places sorted by nearest to you',
'المنطقة':'the area','قريب':'Qareeb','إذن الموقع مقفول':'Location permission is blocked','الإذن مقفول من إعدادات الجهاز، والزرار لوحده مش هيعرف يفتحه. على iPhone: Settings ← Privacy & Security ← Location Services ← Safari Websites ← Allow. وعلى أندرويد: إعدادات المتصفح ← أذونات الموقع ← اسمح. أو اختار منطقتك تحت، والترتيب هيتحسب من مركزها والمسافات هتبان «≈».':'The permission is blocked in your device settings, and the button alone cannot reopen it. On iPhone: Settings > Privacy & Security > Location Services > Safari Websites > Allow. On Android: browser settings > site permissions > Location > Allow. Or pick your area below: we will rank from its centre and every distance will show ≈.','مكانك مش دقيق كفاية':'Your location is not precise enough','المتصفح رجّع مكان تقريبي بعرض ':'The browser returned an approximate location about ','، ومش هنرتّب على أساسه. اختار منطقتك تحت، أو جرّب تاني وخلّي الـGPS شغال.':', so we will not rank by it. Pick your area below, or try again with GPS on.','بنجيب مكانك…':'Getting your location…','وافق على إذن الموقع اللي هيظهر من المتصفح.':'Allow the location prompt when your browser shows it.','حدّد مكانك':'Set your location','اضغط الزرار ووافق على إذن الموقع، ونرتّب لك الأقرب الأول. ولو مش عايز، اختار منطقتك تحت.':'Tap the button and allow location, and we will sort by nearest. If you would rather not, pick your area below.','مكانك الحالي':'Your current location','مرتب بالمسافة. العلامة ≈ معناها إن المسافة تقريبية (مركز منطقة أو إحداثيات على مستوى الحي).':'Sorted by distance. The ≈ mark means the distance is approximate (an area centre, or a coordinate at district level).','مكان مرتب بالأقرب من مكانك':'places sorted by nearest to you','كل المسافات':'Any distance','أي مسافة':'Any distance','أقل من ١ كم':'Under 1 km','أقل من ٣ كم':'Under 3 km','أقل من ٥ كم':'Under 5 km','أقل من ١٠ كم':'Under 10 km','أقرب ١ كم':'Within 1 km','أقرب ٣ كم':'Within 3 km','أقرب ٥ كم':'Within 5 km','أقرب ١٠ كم':'Within 10 km','الكل':'All','مكان · بنجهّز البحث':'places · preparing search','البحث بيدوّر في الدليل كله':'The search covers the whole directory',
    'بيانات ناقصة — بنعرضها برضه ':'Incomplete data — shown anyway','القاهرة والجيزة':'Cairo & Giza',
    'قريب — دليل طبي للقاهرة والجيزة':'Qareeb — a medical directory for Cairo and Giza',
    'القاهرة':'Cairo','الجيزة':'Giza','دليل طبي · القاهرة والجيزة':'Medical directory','مكان محفوظ على جهازك':'places saved on your device','لسه محفظتش حاجة':'Nothing saved yet',
    'دوس على القلب في أي كارت، وهتلاقيه هنا في أي وقت.':'Tap the heart on any card and it will be here.',
    'المستشفيات لسه بتتحمّل.':'Hospitals are still loading.','الصيدليات لسه بتتحمّل.':'Pharmacies are still loading.'
  };
  var INSTALL_EN = {
    'ثبّت «قريب» على شاشتك': 'Put Qareeb on your home screen',
    'يفتح زي أي تطبيق، من غير متجر ومن غير تسجيل.': 'It opens like an app. No store, no sign-up.',
    'آيفون': 'iPhone',
    'أندرويد': 'Android',
    'كمبيوتر': 'Computer',
    'افتح الموقع في سفاري — على الآيفون لازم سفاري، كروم مش بيعرض الخيار ده.':
      'Open the site in Safari. On iPhone it has to be Safari; Chrome does not offer this.',
    'دوس على أيقونة المشاركة في الشريط اللي تحت — مربع طالع منه سهم لفوق.':
      'Tap the share icon in the bottom bar: a square with an arrow pointing up.',
    'اختار «إضافة إلى الشاشة الرئيسية» من القائمة.': 'Choose "Add to Home Screen" from the list.',
    'دوس «إضافة» فوق على الشمال.': 'Tap "Add" at the top left.',
    'افتح الموقع في كروم.': 'Open the site in Chrome.',
    'دوس على النقط التلاتة فوق على اليمين.': 'Tap the three dots at the top right.',
    'اختار «تثبيت التطبيق»، ولو مش لاقيها اختار «إضافة إلى الشاشة الرئيسية».':
      'Choose "Install app", or "Add to Home screen" if that is what you see.',
    'دوس «تثبيت».': 'Tap "Install".',
    'افتح الموقع في كروم أو إيدج على الكمبيوتر.': 'Open the site in Chrome or Edge on the computer.',
    'دوس على أيقونة التثبيت في شريط العنوان، أو من قائمة النقط التلاتة اختار «تثبيت قريب».':
      'Click the install icon in the address bar, or open the three-dot menu and choose "Install Qareeb".',
    'دوس «تثبيت» في النافذة اللي بتطلع.': 'Click "Install" in the window that opens.',
    'ثبّت دلوقتي': 'Install now',
    'هتلاقي أيقونة «قريب» على شاشتك زي أي تطبيق.': 'You will find the Qareeb icon on your home screen, like any app.',
    'اتثبت على شاشتك — هتلاقي أيقونة «قريب» زي أي تطبيق.': 'Installed. The Qareeb icon is on your home screen now.'
  };

  var DICT = {};
  ['AREA_EN','SPEC_EN','TYPE_EN','SVC_EN','UI_EN'].forEach(function () {});
  Object.keys(UI_EN).forEach(function (k) { DICT[k] = UI_EN[k]; });
  Object.keys(TYPE_EN).forEach(function (k) { DICT[k] = TYPE_EN[k]; });
  Object.keys(SVC_EN).forEach(function (k) { DICT[k] = SVC_EN[k]; });
  Object.keys(AREA_EN).forEach(function (k) { DICT[k] = AREA_EN[k]; });
  Object.keys(SPEC_EN).forEach(function (k) { DICT[k] = SPEC_EN[k]; });
  Object.keys(INSTALL_EN).forEach(function (k) { DICT[k] = INSTALL_EN[k]; });

  window.QareebI18N = { dict: DICT, area: AREA_EN, spec: SPEC_EN, type: TYPE_EN, svc: SVC_EN, ui: UI_EN };
})();
