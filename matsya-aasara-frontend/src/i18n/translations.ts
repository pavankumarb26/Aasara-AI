import type { CaseStatus, IncidentType, PreferredLanguage } from '../types/api';

export const AP_COASTAL_DISTRICTS = [
  'Srikakulam',
  'Vizianagaram',
  'Visakhapatnam',
  'Anakapalli',
  'Kakinada',
  'Dr. B.R. Ambedkar Konaseema',
  'West Godavari',
  'Krishna',
  'Bapatla',
  'Prakasam',
  'Sri Potti Sriramulu Nellore',
  'Tirupati',
];

export interface TranslationStrings {
  brandName: string;
  brandTagline: string;
  nav: {
    home: string;
    voice: string;
    report: string;
    track: string;
    assistance: string;
    profile: string;
  };
  common: {
    loading: string;
    retry: string;
    cancel: string;
    save: string;
    submit: string;
    search: string;
    copy: string;
    copied: string;
    backendOnline: string;
    backendOffline: string;
    backendChecking: string;
    prototypeNoticeTitle: string;
    prototypeNoticeBody: string;
    optional: string;
    required: string;
    viewDetails: string;
    clear: string;
    allRightsNote: string;
  };
  incidentTypes: Record<IncidentType, string>;
  caseStatuses: Record<CaseStatus, string>;
  home: {
    badge: string;
    heroTitle: string;
    heroSubtitle: string;
    talkButton: string;
    reportButton: string;
    quickAccessTitle: string;
    quickAccessSubtitle: string;
    cards: {
      voiceTitle: string;
      voiceDesc: string;
      reportTitle: string;
      reportDesc: string;
      trackTitle: string;
      trackDesc: string;
      assistanceTitle: string;
      assistanceDesc: string;
    };
    howItWorksTitle: string;
    steps: {
      title: string;
      desc: string;
    }[];
    trustTitle: string;
    trustItems: {
      title: string;
      desc: string;
    }[];
  };
  voice: {
    title: string;
    subtitle: string;
    modeChat: string;
    modeTranscribe: string;
    newConversation: string;
    conversationLabel: string;
    noConversation: string;
    tapToSpeak: string;
    listening: string;
    processing: string;
    stopAndSend: string;
    uploadAudio: string;
    youSaid: string;
    assistantReply: string;
    playAudio: string;
    pauseAudio: string;
    replayAudio: string;
    noAudioSupport: string;
    micPermissionError: string;
    emptyHistoryTitle: string;
    emptyHistoryDesc: string;
    samplePromptsTitle: string;
    samplePrompts: string[];
    transcribedOnlyLabel: string;
    tipLanguage: string;
    autoPlayLabel: string;
  };
  report: {
    title: string;
    subtitle: string;
    fishermanName: string;
    fishermanNamePlaceholder: string;
    incidentType: string;
    incidentDate: string;
    location: string;
    locationPlaceholder: string;
    description: string;
    descriptionPlaceholder: string;
    linkProfileNote: string;
    noProfileNote: string;
    createProfileLink: string;
    submitButton: string;
    submitting: string;
    successTitle: string;
    successSubtitle: string;
    referenceLabel: string;
    trackThisCase: string;
    reportAnother: string;
    uploadDocOptional: string;
    validationError: string;
    emergencyBannerTitle: string;
    emergencyBannerBody: string;
  };
  track: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    searchButton: string;
    allCasesTitle: string;
    noCasesFound: string;
    caseDetailsTitle: string;
    incidentInfo: string;
    createdAt: string;
    incidentDate: string;
    location: string;
    linkedUser: string;
    statusUpdateTitle: string;
    updateStatusBtn: string;
    statusUpdated: string;
    followUpsTitle: string;
    noFollowUps: string;
    followUpPlaceholder: string;
    dueDateLabel: string;
    addFollowUpBtn: string;
    followUpAdded: string;
    documentsTitle: string;
    noDocuments: string;
    uploadDocTitle: string;
    uploadHint: string;
    selectFile: string;
    uploadBtn: string;
    uploading: string;
    docUploaded: string;
    invalidFileType: string;
    fileTooLarge: string;
    verificationStatus: string;
    pendingBadge: string;
    backToList: string;
  };
  assistance: {
    title: string;
    subtitle: string;
    lastVerified: string;
    stateLabel: string;
    policyPeriod: string;
    parentScheme: string;
    verifiedSectionTitle: string;
    verifiedBadge: string;
    benefitsTitle: string;
    benefitLabels: Record<string, string>;
    timelinesTitle: string;
    timelineLabels: Record<string, string>;
    daysUnit: string;
    eligibilityTitle: string;
    applicationStepsTitle: string;
    unverifiedSectionTitle: string;
    unverifiedBadge: string;
    unverifiedDesc: string;
    officialSourceTitle: string;
    publishedDate: string;
    openSource: string;
    importantNoteTitle: string;
    importantNoteBody: string;
    noSchemes: string;
  };
  weather: {
    navLabel: string;
    title: string;
    subtitle: string;
    useGps: string;
    refresh: string;
    locationLabel: string;
    customGpsNote: string;
    gpsDenied: string;
    gpsUnsupported: string;
    lastUpdated: string;
    cachedBadge: string;
    liveBadge: string;
    currentConditions: string;
    marineConditions: string;
    temperature: string;
    humidity: string;
    windSpeed: string;
    windGusts: string;
    windDirection: string;
    rainfall: string;
    waveHeight: string;
    wavePeriod: string;
    waveDirection: string;
    seaSurfaceTemp: string;
    unavailable: string;
    safetyTitle: string;
    safetySafe: string;
    safetyCaution: string;
    safetyDangerous: string;
    safetyUnknown: string;
    safetyReasons: string;
    hourlyTitle: string;
    dailyTitle: string;
    alertsTitle: string;
    noForecastAlerts: string;
    forecastAdvisoryTag: string;
    officialSourcesTitle: string;
    officialLimitationTitle: string;
    openPortal: string;
    errorLoad: string;
    partialWarning: string;
    recommendedAction: string;
    validUntil: string;
  };
  market: {
    navLabel: string;
    title: string;
    subtitle: string;
    tabPrices: string;
    tabCompare: string;
    tabEstimate: string;
    tabSources: string;
    searchPlaceholder: string;
    allSpecies: string;
    allDistricts: string;
    allTypes: string;
    refresh: string;
    unavailableTitle: string;
    unavailableBody: string;
    apiKeyMissingNote: string;
    freshnessCurrent: string;
    freshnessRecent: string;
    freshnessHistorical: string;
    minPrice: string;
    maxPrice: string;
    modalPrice: string;
    priceDate: string;
    source: string;
    compareTitle: string;
    compareHint: string;
    compareButton: string;
    highestPrice: string;
    lowestPrice: string;
    difference: string;
    noComparable: string;
    estimateTitle: string;
    estimateSpecies: string;
    estimateQuantity: string;
    estimateUnit: string;
    estimateButton: string;
    useGpsDistance: string;
    estimatedGrossValue: string;
    estimateOnlyBadge: string;
    noEstimateData: string;
    officialSourcesTitle: string;
    openSource: string;
    referenceMarketsTitle: string;
    historyTitle: string;
    historyInsufficient: string;
  };
  profile: {
    title: string;
    subtitle: string;
    activeProfileTitle: string;
    noProfileTitle: string;
    noProfileDesc: string;
    createProfileTitle: string;
    loadExistingTitle: string;
    loadPlaceholder: string;
    loadButton: string;
    signOutButton: string;
    userIdLabel: string;
    nameLabel: string;
    namePlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    villageLabel: string;
    villagePlaceholder: string;
    districtLabel: string;
    districtPlaceholder: string;
    preferredLangLabel: string;
    memoryConsentLabel: string;
    memoryConsentDesc: string;
    createButton: string;
    creating: string;
    createdSuccess: string;
    loadedSuccess: string;
    associatedCasesTitle: string;
    noAssociatedCases: string;
    refreshCases: string;
    nameRequiredError: string;
    invalidUserIdError: string;
    localOnlyHint: string;
  };
}

export const translations: Record<PreferredLanguage, TranslationStrings> = {
  English: {
    brandName: 'Matsya Aasara AI',
    brandTagline: 'Voice-first coastal assistance for Andhra Pradesh fishermen & families',
    nav: {
      home: 'Home',
      voice: 'Voice AI',
      report: 'Report',
      track: 'Track Case',
      assistance: 'Schemes',
      profile: 'Profile',
    },
    common: {
      loading: 'Loading...',
      retry: 'Try again',
      cancel: 'Cancel',
      save: 'Save',
      submit: 'Submit',
      search: 'Search',
      copy: 'Copy',
      copied: 'Copied',
      backendOnline: 'Backend connected',
      backendOffline: 'Backend unreachable',
      backendChecking: 'Checking backend...',
      prototypeNoticeTitle: 'Prototype Information System',
      prototypeNoticeBody:
        'Cases recorded here are stored in the Matsya Aasara prototype database. This does not submit an official government claim or replace contacting your local Fisheries Department.',
      optional: 'Optional',
      required: 'Required',
      viewDetails: 'View details',
      clear: 'Clear',
      allRightsNote:
        'Matsya Aasara AI · Andhra Pradesh Fisheries Support Prototype. Verify all benefits, eligibility, and procedures with the local Fisheries Department.',
    },
    incidentTypes: {
      missing_fisherman: 'Missing fisherman',
      fishing_accident: 'Fishing accident',
      injury: 'Injury',
      other: 'Other',
    },
    caseStatuses: {
      'Recorded - Prototype': 'Recorded - Prototype',
      'Under review': 'Under review',
      'Action needed': 'Action needed',
      Resolved: 'Resolved',
      Closed: 'Closed',
    },
    home: {
      badge: 'Andhra Pradesh · Telugu & English',
      heroTitle: 'Trusted voice-first guidance for fishermen and their families',
      heroSubtitle:
        'Speak in Telugu or English to understand safety steps, record fishing incidents, track follow-ups, and review verified government insurance information.',
      talkButton: 'Talk to Matsya Aasara',
      reportButton: 'Report an Incident',
      quickAccessTitle: 'How can we help you today?',
      quickAccessSubtitle:
        'Choose an option below to get clear guidance, manage a case, or review verified assistance details.',
      cards: {
        voiceTitle: 'Voice Assistant',
        voiceDesc: 'Ask questions by speaking in Telugu or English and hear calm, clear spoken answers.',
        reportTitle: 'Report an Incident',
        reportDesc: 'Record a missing fisherman, fishing accident, injury, or other marine incident.',
        trackTitle: 'Track a Case',
        trackDesc: 'Search by case reference to view status updates, follow-ups, and uploaded documents.',
        assistanceTitle: 'Government Assistance',
        assistanceDesc: 'View verified scheme details, benefit amounts, timelines, and unverified items to confirm.',
      },
      howItWorksTitle: 'Built for clarity in difficult moments',
      steps: [
        {
          title: '1. Speak naturally',
          desc: 'Use your microphone in Telugu or English. The Flask voice service transcribes your question and replies with speech.',
        },
        {
          title: '2. Record & track',
          desc: 'Log incident details to receive a case reference (e.g., MA-YYYYMMDD-XXXXXX), add follow-ups, and attach documents.',
        },
        {
          title: '3. Verify official schemes',
          desc: 'Clearly see what comes from official sources and what still needs confirmation from your Fisheries Department.',
        },
      ],
      trustTitle: 'Verification & honesty first',
      trustItems: [
        {
          title: 'Verified vs. unverified clearly separated',
          desc: 'Every scheme separates documented facts from items that must be checked locally, such as individual enrollment.',
        },
        {
          title: 'No invented phone numbers or claims',
          desc: 'This platform never fabricates helplines, approval guarantees, or compensation eligibility.',
        },
        {
          title: 'Designed for mobile & desktop',
          desc: 'Large touch targets and clear Telugu typography make it comfortable on phones along the coast.',
        },
      ],
    },
    voice: {
      title: 'Voice Assistant',
      subtitle:
        'Speak in Telugu or English. Audio is processed directly by the Matsya Aasara Flask backend (speech recognition, AI response, and spoken WAV playback).',
      modeChat: 'Voice Chat (AI + Audio)',
      modeTranscribe: 'Transcribe Only',
      newConversation: 'New conversation',
      conversationLabel: 'Conversation ID',
      noConversation: 'Starts automatically when you speak',
      tapToSpeak: 'Tap to speak',
      listening: 'Recording… tap to stop & send',
      processing: 'Processing with backend…',
      stopAndSend: 'Stop & send',
      uploadAudio: 'Or upload audio file',
      youSaid: 'Recognized speech',
      assistantReply: 'Matsya Aasara AI',
      playAudio: 'Play response',
      pauseAudio: 'Pause',
      replayAudio: 'Replay',
      noAudioSupport: 'Your browser does not support audio playback.',
      micPermissionError:
        'Microphone access was denied or is unavailable. Please allow microphone permission or upload an audio file instead.',
      emptyHistoryTitle: 'Ready when you are',
      emptyHistoryDesc:
        'Tap the microphone button and ask in Telugu or English about missing fishermen steps, fishing accidents, insurance benefits, or documents.',
      samplePromptsTitle: 'Examples you can say aloud',
      samplePrompts: [
        'మా నాన్న చేపల వేటకు వెళ్లి తిరిగి రాలేదు, నేను ఇప్పుడు ఏమి చేయాలి?',
        'What are the benefits under the Group Accident Insurance Scheme in Andhra Pradesh?',
        'ప్రమాద బీమా క్లెయిమ్ చేయడానికి ఎన్ని రోజుల గడువు ఉంది?',
        'Which documents should I confirm with the local Fisheries Department?',
      ],
      transcribedOnlyLabel: 'Transcript only',
      tipLanguage: 'Reply language follows your spoken language (Telugu or English).',
      autoPlayLabel: 'Auto-play replies',
    },
    report: {
      title: 'Report an Incident',
      subtitle: 'Record incident details to generate a prototype case reference number for tracking and follow-ups.',
      fishermanName: 'Fisherman name',
      fishermanNamePlaceholder: 'Enter full name of the fisherman',
      incidentType: 'Incident type',
      incidentDate: 'Incident date',
      location: 'Location / Harbour / Village',
      locationPlaceholder: 'e.g., Nizampatnam Harbour, Bapatla District',
      description: 'Description',
      descriptionPlaceholder: 'Briefly describe what happened, vessel details if known, and immediate situation...',
      linkProfileNote: 'This incident will be linked to your active profile:',
      noProfileNote: 'No profile linked (optional). You can still submit now, or create a profile first to group your cases.',
      createProfileLink: 'Set up profile',
      submitButton: 'Submit incident report',
      submitting: 'Submitting report...',
      successTitle: 'Incident recorded successfully',
      successSubtitle: 'Save this case reference number so you can track updates, add follow-ups, and upload documents.',
      referenceLabel: 'Case reference',
      trackThisCase: 'Track this case',
      reportAnother: 'Report another incident',
      uploadDocOptional: 'You can also upload supporting documents (PDF, PNG, JPG up to 5 MB) from the Track Case page.',
      validationError: 'Please fill in fisherman name, incident type, description, and location.',
      emergencyBannerTitle: 'Urgent situations',
      emergencyBannerBody:
        'For an active missing-person or medical emergency, contact local coastal authorities, harbour officials, or your nearest Fisheries Department directly. This prototype form only logs case records locally.',
    },
    track: {
      title: 'Track a Case',
      subtitle: 'Search using your case reference number or select from recorded cases below.',
      searchPlaceholder: 'Enter case reference (e.g., MA-20261227-ABC123)',
      searchButton: 'Search case',
      allCasesTitle: 'Recorded cases',
      noCasesFound: 'No cases found yet.',
      caseDetailsTitle: 'Case details',
      incidentInfo: 'Incident details',
      createdAt: 'Recorded on',
      incidentDate: 'Incident date',
      location: 'Location',
      linkedUser: 'Profile ID',
      statusUpdateTitle: 'Update case status',
      updateStatusBtn: 'Update status',
      statusUpdated: 'Case status updated.',
      followUpsTitle: 'Follow-ups',
      noFollowUps: 'No follow-ups recorded yet.',
      followUpPlaceholder: 'Add a follow-up action (e.g., Visited Fisheries office to verify policy)',
      dueDateLabel: 'Due date',
      addFollowUpBtn: 'Add follow-up',
      followUpAdded: 'Follow-up added.',
      documentsTitle: 'Uploaded documents',
      noDocuments: 'No documents uploaded for this case yet.',
      uploadDocTitle: 'Upload supporting document',
      uploadHint: 'Allowed formats: PDF, PNG, JPG, JPEG · Maximum 5 MB',
      selectFile: 'Choose file',
      uploadBtn: 'Upload document',
      uploading: 'Uploading...',
      docUploaded: 'Document uploaded and marked Pending verification.',
      invalidFileType: 'Only PDF, PNG, JPG, and JPEG files are allowed.',
      fileTooLarge: 'Maximum file size is 5 MB.',
      verificationStatus: 'Verification',
      pendingBadge: 'Pending',
      backToList: 'Back to all cases',
    },
    assistance: {
      title: 'Government Assistance',
      subtitle: 'Verified scheme information retrieved directly from the Matsya Aasara backend, clearly separated from unverified details.',
      lastVerified: 'Last verified',
      stateLabel: 'State',
      policyPeriod: 'Policy period',
      parentScheme: 'Parent scheme',
      verifiedSectionTitle: 'Verified Scheme Information',
      verifiedBadge: 'Verified source',
      benefitsTitle: 'Stated Benefit Amounts',
      benefitLabels: {
        accidental_death: 'Accidental Death',
        permanent_total_disability: 'Permanent Total Disability',
        permanent_partial_disability: 'Permanent Partial Disability',
        accidental_hospitalization: 'Accidental Hospitalization',
      },
      timelinesTitle: 'Stated Claim Timelines',
      timelineLabels: {
        accident_intimation_days: 'Accident intimation window',
        complete_claim_submission_days: 'Complete claim submission window',
      },
      daysUnit: 'days',
      eligibilityTitle: 'Eligibility & Policy Conditions',
      applicationStepsTitle: 'Recommended Next Steps',
      unverifiedSectionTitle: 'Unverified Information — Confirm Officially',
      unverifiedBadge: 'Needs verification',
      unverifiedDesc:
        'The items below are NOT confirmed by this platform. Please confirm them directly with your local Fisheries Department.',
      officialSourceTitle: 'Official Source',
      publishedDate: 'Published',
      openSource: 'Open official press release',
      importantNoteTitle: 'Important reminder for families',
      importantNoteBody:
        'Benefit amounts depend strictly on policy terms and eligibility. A missing-person incident alone does not automatically establish an accidental death insurance claim, and the 120-day / 180-day timelines apply to the stated accident insurance claim process.',
      noSchemes: 'No schemes are currently listed in the backend assistance dataset.',
    },
    profile: {
      title: 'User Profile',
      subtitle: 'Create or load a family profile to keep your language preference and associated incident cases together.',
      activeProfileTitle: 'Active profile',
      noProfileTitle: 'No active profile yet',
      noProfileDesc: 'Create a profile below or load an existing profile using its User ID from the backend.',
      createProfileTitle: 'Create new profile',
      loadExistingTitle: 'Load existing profile by User ID',
      loadPlaceholder: 'Enter User ID (e.g., 1)',
      loadButton: 'Load profile',
      signOutButton: 'Switch / clear profile',
      userIdLabel: 'User ID',
      nameLabel: 'Full name',
      namePlaceholder: 'Enter your name',
      phoneLabel: 'Phone number',
      phonePlaceholder: 'e.g., 9876543210',
      villageLabel: 'Village / Harbour',
      villagePlaceholder: 'Enter village or fishing harbour',
      districtLabel: 'District',
      districtPlaceholder: 'Select coastal district',
      preferredLangLabel: 'Preferred language',
      memoryConsentLabel: 'Consent to conversation memory',
      memoryConsentDesc: 'Allow storing profile preference to remember context during assistance sessions.',
      createButton: 'Create profile',
      creating: 'Creating profile...',
      createdSuccess: 'Profile created and linked to this device.',
      loadedSuccess: 'Profile loaded from backend.',
      associatedCasesTitle: 'Associated cases',
      noAssociatedCases: 'No cases are linked to this profile yet.',
      refreshCases: 'Refresh cases',
      nameRequiredError: 'Please enter your name to create a profile.',
      invalidUserIdError: 'Please enter a valid numeric User ID.',
      localOnlyHint: 'Your active User ID is saved in this browser so you can easily view linked cases on return.',
    },
    weather: {
      navLabel: 'Weather',
      title: 'Marine Weather & Sea Condition Alerts',
      subtitle: 'Live forecast data from Open-Meteo Forecast & Marine APIs paired with official IMD and INCOIS warning portals.',
      useGps: 'Use My GPS',
      refresh: 'Refresh',
      locationLabel: 'Coastal Location / Fishing Area',
      customGpsNote: 'Using your GPS coordinates',
      gpsDenied: 'Location permission denied. Please choose a coastal location manually.',
      gpsUnsupported: 'GPS geolocation is not supported on this device.',
      lastUpdated: 'Last updated',
      cachedBadge: 'Cached (≤15 min)',
      liveBadge: 'Live fetch',
      currentConditions: 'Current Weather Conditions',
      marineConditions: 'Marine & Sea Conditions',
      temperature: 'Air Temperature',
      humidity: 'Humidity',
      windSpeed: 'Wind Speed',
      windGusts: 'Wind Gusts',
      windDirection: 'Wind Direction',
      rainfall: 'Rainfall',
      waveHeight: 'Wave Height',
      wavePeriod: 'Wave Period',
      waveDirection: 'Wave Direction',
      seaSurfaceTemp: 'Sea Surface Temp',
      unavailable: 'Unavailable',
      safetyTitle: 'Forecast-Based Sea Safety Indicator',
      safetySafe: 'Lower Forecast Risk — Check Official Warnings',
      safetyCaution: 'Caution — Moderate Sea/Weather Risk',
      safetyDangerous: 'Dangerous — Avoid Going to Sea',
      safetyUnknown: 'Forecast Data Unavailable',
      safetyReasons: 'Assessment Reasons',
      hourlyTitle: 'Next 24 Hours Forecast',
      dailyTitle: 'Next 7 Days Forecast',
      alertsTitle: 'Forecast-Derived Advisories & Warnings',
      noForecastAlerts: 'No forecast threshold advisories triggered in the next 24 hours. Still check official IMD & INCOIS warnings.',
      forecastAdvisoryTag: 'Model Forecast Advisory (Not an official govt warning)',
      officialSourcesTitle: 'Official Government Warning Portals (IMD / INCOIS / APSDMA)',
      officialLimitationTitle: 'Official Warning Feed Limitation',
      openPortal: 'Open Official Portal',
      errorLoad: 'Unable to fetch live weather data right now. Please try again or check official IMD/INCOIS portals directly.',
      partialWarning: 'Some forecast sources did not respond:',
      recommendedAction: 'Recommended action',
      validUntil: 'Valid until',
    },
    market: {
      navLabel: 'Market Prices',
      title: 'Fish Market Prices & Selling Assistance',
      subtitle: 'Dated, verified fish market prices (never fabricated), cross-market comparison, and gross selling value estimates.',
      tabPrices: 'Market Prices',
      tabCompare: 'Compare Markets',
      tabEstimate: 'Selling Calculator',
      tabSources: 'Sources & Portals',
      searchPlaceholder: 'Search fish (e.g. prawns, catla, tuna)...',
      allSpecies: 'All Species',
      allDistricts: 'All Districts',
      allTypes: 'All Price Types',
      refresh: 'Sync / Refresh',
      unavailableTitle: 'Price data currently unavailable',
      unavailableBody: 'No verified market price records match your filters right now. Matsya Aasara never displays fake or estimated sample prices as real market data.',
      apiKeyMissingNote: 'Live AGMARKNET sync requires DATA_GOV_IN_API_KEY in the backend environment. Meanwhile, use the official NFDB FMPIS or MPEDA portals below.',
      freshnessCurrent: 'Current (≤2 days)',
      freshnessRecent: 'Recent (3–7 days)',
      freshnessHistorical: 'Historical (>7 days)',
      minPrice: 'Min',
      maxPrice: 'Max',
      modalPrice: 'Modal / Reported',
      priceDate: 'Price date',
      source: 'Source',
      compareTitle: 'Compare Prices Across Markets',
      compareHint: 'Compares only compatible INR/kg records within a 7-day window. Transport cost, freshness, demand, and auction conditions affect final returns.',
      compareButton: 'Compare',
      highestPrice: 'Highest Reported',
      lowestPrice: 'Lowest Reported',
      difference: 'Price Difference',
      noComparable: 'No comparable verified records available for this species yet.',
      estimateTitle: 'Selling Assistance — Gross Value Estimator',
      estimateSpecies: 'Fish Species',
      estimateQuantity: 'Quantity Caught',
      estimateUnit: 'Unit',
      estimateButton: 'Calculate Estimate',
      useGpsDistance: 'Include GPS Distance',
      estimatedGrossValue: 'Estimated Gross Value',
      estimateOnlyBadge: 'ESTIMATE ONLY — Not guaranteed',
      noEstimateData: 'No verified INR/kg price records are available for this fish species to calculate an estimate.',
      officialSourcesTitle: 'Official Fish Market Price Sources',
      openSource: 'Open Portal',
      referenceMarketsTitle: 'Major Coastal Reference Markets (Opening hours not verified here)',
      historyTitle: 'Price History Trend',
      historyInsufficient: 'At least 2 dated price records are required to display a trend chart.',
    },
  },
  Telugu: {
    brandName: 'మత్స్య ఆసరా AI',
    brandTagline: 'ఆంధ్రప్రదేశ్ మత్స్యకారులు మరియు వారి కుటుంబాల కోసం వాయిస్ ఆధారిత సహాయ వేదిక',
    nav: {
      home: 'హోమ్',
      voice: 'వాయిస్ AI',
      report: 'ఫిర్యాదు',
      track: 'కేసు స్థితి',
      assistance: 'పథకాలు',
      profile: 'ప్రొఫైల్',
    },
    common: {
      loading: 'లోడ్ అవుతోంది...',
      retry: 'మళ్లీ ప్రయత్నించండి',
      cancel: 'రద్దు చేయండి',
      save: 'సేవ్ చేయండి',
      submit: 'సమర్పించండి',
      search: 'వెతకండి',
      copy: 'కాపీ',
      copied: 'కాపీ అయింది',
      backendOnline: 'బ్యాకెండ్ కనెక్ట్ అయింది',
      backendOffline: 'బ్యాకెండ్ అందుబాటులో లేదు',
      backendChecking: 'బ్యాకెండ్ తనిఖీ అవుతోంది...',
      prototypeNoticeTitle: 'ప్రోటోటైప్ సమాచార వ్యవస్థ',
      prototypeNoticeBody:
        'ఇక్కడ నమోదైన కేసులు మత్స్య ఆసరా ప్రోటోటైప్ డేటాబేస్‌లో భద్రపరచబడతాయి. ఇది అధికారిక ప్రభుత్వ క్లెయిమ్ కాదు మరియు స్థానిక మత్స్య శాఖను సంప్రదించడానికి ప్రత్యామ్నాయం కాదు.',
      optional: 'ఐచ్ఛికం',
      required: 'తప్పనిసరి',
      viewDetails: 'వివరాలు చూడండి',
      clear: 'క్లియర్',
      allRightsNote:
        'మత్స్య ఆసరా AI · ఆంధ్రప్రదేశ్ మత్స్య సహాయ ప్రోటోటైప్. అన్ని ప్రయోజనాలు, అర్హతలు మరియు విధానాలను స్థానిక మత్స్య శాఖ వద్ద నిర్ధారించుకోండి.',
    },
    incidentTypes: {
      missing_fisherman: 'తప్పిపోయిన మత్స్యకారుడు',
      fishing_accident: 'చేపల వేట ప్రమాదం',
      injury: 'గాయం',
      other: 'ఇతర సంఘటన',
    },
    caseStatuses: {
      'Recorded - Prototype': 'నమోదు చేయబడింది - ప్రోటోటైప్',
      'Under review': 'సమీక్షలో ఉంది',
      'Action needed': 'చర్య అవసరం',
      Resolved: 'పరిష్కరించబడింది',
      Closed: 'ముగించబడింది',
    },
    home: {
      badge: 'ఆంధ్రప్రదేశ్ · తెలుగు & English',
      heroTitle: 'మత్స్యకారులు మరియు కుటుంబాలకు నమ్మకమైన వాయిస్ ఆధారిత మార్గదర్శకం',
      heroSubtitle:
        'భద్రతా చర్యలను తెలుసుకోవడానికి, సంఘటనలను నమోదు చేయడానికి, కేసు స్థితిని ట్రాక్ చేయడానికి మరియు ధృవీకరించిన ప్రభుత్వ బీమా సమాచారం కోసం తెలుగులో లేదా ఇంగ్లీష్‌లో మాట్లాడండి.',
      talkButton: 'మత్స్య ఆసరాతో మాట్లాడండి',
      reportButton: 'సంఘటనను నమోదు చేయండి',
      quickAccessTitle: 'మేము మీకు ఎలా సహాయం చేయగలము?',
      quickAccessSubtitle:
        'స్పష్టమైన మార్గదర్శకం పొందడానికి, కేసును నిర్వహించడానికి లేదా ధృవీకరించిన పథకాల వివరాలను చూడటానికి క్రింది ఎంపికలలో ఒకదాన్ని ఎంచుకోండి.',
      cards: {
        voiceTitle: 'వాయిస్ అసిస్టెంట్',
        voiceDesc: 'తెలుగులో లేదా ఇంగ్లీష్‌లో మాట్లాడి ప్రశ్నలు అడగండి మరియు స్పష్టమైన వాయిస్ సమాధానాలు వినండి.',
        reportTitle: 'సంఘటనను నమోదు చేయండి',
        reportDesc: 'తప్పిపోయిన మత్స్యకారుడు, వేట ప్రమాదం, గాయం లేదా ఇతర సంఘటనను నమోదు చేయండి.',
        trackTitle: 'కేసును ట్రాక్ చేయండి',
        trackDesc: 'కేసు రిఫరెన్స్ నంబర్‌తో స్థితి, ఫాలో-అప్‌లు మరియు అప్‌లోడ్ చేసిన పత్రాలను చూడండి.',
        assistanceTitle: 'ప్రభుత్వ సహాయం',
        assistanceDesc: 'ధృవీకరించిన పథకాల వివరాలు, బీమా మొత్తాలు, గడువులు మరియు నిర్ధారించుకోవాల్సిన అంశాలను చూడండి.',
      },
      howItWorksTitle: 'కష్ట సమయాల్లో స్పష్టమైన సహాయం',
      steps: [
        {
          title: '1. సహజంగా మాట్లాడండి',
          desc: 'తెలుగులో లేదా ఇంగ్లీష్‌లో మైక్రోఫోన్ ద్వారా మాట్లాడండి. ఫ్లాస్క్ వాయిస్ సర్వీస్ మీ మాటను గుర్తించి వాయిస్ ద్వారా సమాధానం ఇస్తుంది.',
        },
        {
          title: '2. నమోదు & ట్రాక్ చేయండి',
          desc: 'సంఘటన వివరాలు నమోదు చేసి కేసు రిఫరెన్స్ నంబర్ పొందండి, ఫాలో-అప్‌లు మరియు పత్రాలను జత చేయండి.',
        },
        {
          title: '3. అధికారిక పథకాలను నిర్ధారించండి',
          desc: 'ఏ సమాచారం అధికారిక మూలాల నుండి వచ్చిందో మరియు ఏది మత్స్య శాఖ వద్ద నిర్ధారించుకోవాలో స్పష్టంగా చూడండి.',
        },
      ],
      trustTitle: 'నిజాయితీ మరియు ధృవీకరణకు ప్రాధాన్యత',
      trustItems: [
        {
          title: 'ధృవీకరించిన మరియు ధృవీకరించని సమాచారం వేరుగా',
          desc: 'ప్రతి పథకంలో అధికారిక సమాచారాన్ని, స్థానికంగా తనిఖీ చేయాల్సిన అంశాల నుండి స్పష్టంగా వేరు చేసి చూపిస్తాము.',
        },
        {
          title: 'కల్పిత ఫోన్ నంబర్లు లేదా హామీలు లేవు',
          desc: 'ఈ వేదిక ఎప్పుడూ ధృవీకరించని హెల్ప్‌లైన్ నంబర్లు లేదా బీమా ఆమోద హామీలను చూపదు.',
        },
        {
          title: 'మొబైల్ & డెస్క్‌టాప్ అనుకూలం',
          desc: 'సులభమైన బటన్లు మరియు స్పష్టమైన తెలుగు ఫాంట్‌తో ఫోన్లలో కూడా సులభంగా ఉపయోగించవచ్చు.',
        },
      ],
    },
    voice: {
      title: 'వాయిస్ అసిస్టెంట్',
      subtitle:
        'తెలుగులో లేదా ఇంగ్లీష్‌లో మాట్లాడండి. మీ ఆడియో నేరుగా మత్స్య ఆసరా ఫ్లాస్క్ బ్యాకెండ్ ద్వారా ప్రాసెస్ చేయబడుతుంది.',
      modeChat: 'వాయిస్ చాట్ (AI + ఆడియో)',
      modeTranscribe: 'మాటను టెక్స్ట్‌గా మార్చండి',
      newConversation: 'కొత్త సంభాషణ',
      conversationLabel: 'సంభాషణ ID',
      noConversation: 'మీరు మాట్లాడినప్పుడు ఆటోమేటిక్‌గా మొదలవుతుంది',
      tapToSpeak: 'మాట్లాడటానికి నొక్కండి',
      listening: 'రికార్డింగ్ అవుతోంది… ఆపి పంపడానికి నొక్కండి',
      processing: 'బ్యాకెండ్ ప్రాసెస్ చేస్తోంది…',
      stopAndSend: 'ఆపి పంపండి',
      uploadAudio: 'లేదా ఆడియో ఫైల్ అప్‌లోడ్ చేయండి',
      youSaid: 'గుర్తించిన మాట',
      assistantReply: 'మత్స్య ఆసరా AI',
      playAudio: 'వినండి',
      pauseAudio: 'ఆపండి',
      replayAudio: 'మళ్లీ వినండి',
      noAudioSupport: 'మీ బ్రౌజర్ ఆడియో ప్లేబ్యాక్‌ను సపోర్ట్ చేయడం లేదు.',
      micPermissionError:
        'మైక్రోఫోన్ అనుమతి అందుబాటులో లేదు. దయచేసి మైక్రోఫోన్ అనుమతి ఇవ్వండి లేదా ఆడియో ఫైల్ అప్‌లోడ్ చేయండి.',
      emptyHistoryTitle: 'సహాయం చేయడానికి సిద్ధంగా ఉన్నాము',
      emptyHistoryDesc:
        'మైక్రోఫోన్ బటన్ నొక్కి తప్పిపోయిన మత్స్యకారులు, వేట ప్రమాదాలు, బీమా ప్రయోజనాలు లేదా అవసరమైన పత్రాల గురించి తెలుగులో లేదా ఇంగ్లీష్‌లో అడగండి.',
      samplePromptsTitle: 'మీరు అడగగల కొన్ని ప్రశ్నలు',
      samplePrompts: [
        'మా నాన్న చేపల వేటకు వెళ్లి తిరిగి రాలేదు, నేను ఇప్పుడు ఏమి చేయాలి?',
        'ప్రమాద బీమా క్లెయిమ్ చేయడానికి ఎన్ని రోజుల గడువు ఉంది?',
        'గ్రూప్ యాక్సిడెంట్ ఇన్సూరెన్స్ పథకంలో ఎంత సహాయం లభిస్తుంది?',
        'What documents should I confirm with the local Fisheries Department?',
      ],
      transcribedOnlyLabel: 'టెక్స్ట్ మాత్రమే',
      tipLanguage: 'మీరు మాట్లాడిన భాషలోనే (తెలుగు లేదా ఇంగ్లీష్) సమాధానం వస్తుంది.',
      autoPlayLabel: 'ఆటో-ప్లే సమాధానాలు',
    },
    report: {
      title: 'సంఘటనను నమోదు చేయండి',
      subtitle: 'కేసును ట్రాక్ చేయడానికి మరియు ఫాలో-అప్‌ల కోసం సంఘటన వివరాలను నమోదు చేయండి.',
      fishermanName: 'మత్స్యకారుడి పేరు',
      fishermanNamePlaceholder: 'మత్స్యకారుడి పూర్తి పేరు రాయండి',
      incidentType: 'సంఘటన రకం',
      incidentDate: 'సంఘటన తేదీ',
      location: 'ప్రదేశం / హార్బర్ / గ్రామం',
      locationPlaceholder: 'ఉదా: నిజాంపట్నం హార్బర్, బాపట్ల జిల్లా',
      description: 'వివరణ',
      descriptionPlaceholder: 'ఏమి జరిగింది, పడవ వివరాలు (తెలిస్తే), ప్రస్తుత పరిస్థితి గురించి రాయండి...',
      linkProfileNote: 'ఈ సంఘటన మీ ప్రస్తుత ప్రొఫైల్‌తో జతచేయబడుతుంది:',
      noProfileNote: 'ప్రొఫైల్ లింక్ చేయబడలేదు (ఐచ్ఛికం). మీరు ఇప్పుడే నమోదు చేయవచ్చు లేదా ముందుగా ప్రొఫైల్ సృష్టించవచ్చు.',
      createProfileLink: 'ప్రొఫైల్ సెట్ చేయండి',
      submitButton: 'సంఘటనను సమర్పించండి',
      submitting: 'నమోదు అవుతోంది...',
      successTitle: 'సంఘటన విజయవంతంగా నమోదైంది',
      successSubtitle: 'అప్‌డేట్‌లు చూడటానికి, ఫాలో-అప్‌లు మరియు పత్రాలు జత చేయడానికి ఈ రిఫరెన్స్ నంబర్‌ను భద్రపరచుకోండి.',
      referenceLabel: 'కేసు రిఫరెన్స్',
      trackThisCase: 'ఈ కేసును ట్రాక్ చేయండి',
      reportAnother: 'మరొక సంఘటన నమోదు చేయండి',
      uploadDocOptional: 'మీరు "కేసు స్థితి" పేజీలో సంబంధిత పత్రాలను (PDF, PNG, JPG గరిష్టంగా 5 MB) అప్‌లోడ్ చేయవచ్చు.',
      validationError: 'దయచేసి మత్స్యకారుడి పేరు, సంఘటన రకం, వివరణ మరియు ప్రదేశం పూరించండి.',
      emergencyBannerTitle: 'అత్యవసర పరిస్థితులలో',
      emergencyBannerBody:
        'తక్షణ రక్షణ లేదా వైద్య అత్యవసర పరిస్థితి ఉంటే, దయచేసి నేరుగా స్థానిక కోస్టల్ అధికారులు, హార్బర్ అధికారులు లేదా సమీప మత్స్య శాఖను సంప్రదించండి. ఈ ఫారమ్ ప్రోటోటైప్ రికార్డుల కోసం మాత్రమే.',
    },
    track: {
      title: 'కేసు స్థితిని ట్రాక్ చేయండి',
      subtitle: 'కేసు రిఫరెన్స్ నంబర్‌తో వెతకండి లేదా క్రింది నమోదైన కేసులలో ఒకదాన్ని ఎంచుకోండి.',
      searchPlaceholder: 'కేసు రిఫరెన్స్ నంబర్ నమోదు చేయండి (ఉదా: MA-20261227-ABC123)',
      searchButton: 'కేసు వెతకండి',
      allCasesTitle: 'నమోదైన కేసులు',
      noCasesFound: 'ఇంకా ఏ కేసులు నమోదు కాలేదు.',
      caseDetailsTitle: 'కేసు వివరాలు',
      incidentInfo: 'సంఘటన వివరాలు',
      createdAt: 'నమోదైన తేదీ',
      incidentDate: 'సంఘటన తేదీ',
      location: 'ప్రదేశం',
      linkedUser: 'ప్రొఫైల్ ID',
      statusUpdateTitle: 'కేసు స్థితిని అప్‌డేట్ చేయండి',
      updateStatusBtn: 'స్థితిని మార్చండి',
      statusUpdated: 'కేసు స్థితి అప్‌డేట్ అయింది.',
      followUpsTitle: 'ఫాలో-అప్‌లు',
      noFollowUps: 'ఇంకా ఎలాంటి ఫాలో-అప్‌లు లేవు.',
      followUpPlaceholder: 'ఫాలో-అప్ చర్యను రాయండి (ఉదా: పాలసీ నిర్ధారణ కోసం మత్స్య శాఖ కార్యాలయానికి వెళ్లాము)',
      dueDateLabel: 'గడువు తేదీ',
      addFollowUpBtn: 'ఫాలో-అప్ జోడించండి',
      followUpAdded: 'ఫాలో-అప్ జోడించబడింది.',
      documentsTitle: 'అప్‌లోడ్ చేసిన పత్రాలు',
      noDocuments: 'ఈ కేసుకు ఇంకా ఎలాంటి పత్రాలు అప్‌లోడ్ కాలేదు.',
      uploadDocTitle: 'సంబంధిత పత్రాన్ని అప్‌లోడ్ చేయండి',
      uploadHint: 'అనుమతించబడే ఫైళ్లు: PDF, PNG, JPG, JPEG · గరిష్టంగా 5 MB',
      selectFile: 'ఫైల్ ఎంచుకోండి',
      uploadBtn: 'అప్‌లోడ్ చేయండి',
      uploading: 'అప్‌లోడ్ అవుతోంది...',
      docUploaded: 'పత్రం అప్‌లోడ్ అయింది (ధృవీకరణ పెండింగ్‌లో ఉంది).',
      invalidFileType: 'PDF, PNG, JPG మరియు JPEG ఫైళ్లు మాత్రమే అనుమతించబడతాయి.',
      fileTooLarge: 'గరిష్ట ఫైల్ పరిమాణం 5 MB.',
      verificationStatus: 'ధృవీకరణ',
      pendingBadge: 'పెండింగ్',
      backToList: 'అన్ని కేసులకు తిరిగి వెళ్ళండి',
    },
    assistance: {
      title: 'ప్రభుత్వ సహాయం & పథకాలు',
      subtitle: 'బ్యాకెండ్ నుండి సేకరించిన ధృవీకరించిన పథకాల వివరాలు, నిర్ధారించుకోవాల్సిన అంశాలతో వేరుగా చూపబడ్డాయి.',
      lastVerified: 'చివరిసారి ధృవీకరించిన తేదీ',
      stateLabel: 'రాష్ట్రం',
      policyPeriod: 'పాలసీ కాలపరిమితి',
      parentScheme: 'ప్రధాన పథకం',
      verifiedSectionTitle: 'ధృవీకరించిన పథకం సమాచారం',
      verifiedBadge: 'ధృవీకరించిన మూలం',
      benefitsTitle: 'పేర్కొన్న ప్రయోజన మొత్తాలు',
      benefitLabels: {
        accidental_death: 'ప్రమాదవశాత్తు మరణం',
        permanent_total_disability: 'శాశ్వత పూర్తి వైకల్యం',
        permanent_partial_disability: 'శాశ్వత పాక్షిక వైకల్యం',
        accidental_hospitalization: 'ప్రమాద ఆసుపత్రి ఖర్చులు',
      },
      timelinesTitle: 'పేర్కొన్న క్లెయిమ్ గడువులు',
      timelineLabels: {
        accident_intimation_days: 'ప్రమాద సమాచారం ఇచ్చే గడువు',
        complete_claim_submission_days: 'పూర్తి క్లెయిమ్ సమర్పించే గడువు',
      },
      daysUnit: 'రోజులు',
      eligibilityTitle: 'అర్హత & పాలసీ షరతులు',
      applicationStepsTitle: 'తదుపరి సూచించిన చర్యలు',
      unverifiedSectionTitle: 'ధృవీకరించని సమాచారం — అధికారికంగా నిర్ధారించండి',
      unverifiedBadge: 'నిర్ధారణ అవసరం',
      unverifiedDesc:
        'క్రింది అంశాలు ఈ వేదిక ద్వారా ధృవీకరించబడలేదు. దయచేసి మీ స్థానిక మత్స్య శాఖ వద్ద వీటిని నిర్ధారించుకోండి.',
      officialSourceTitle: 'అధికారిక మూలం',
      publishedDate: 'ప్రచురణ తేదీ',
      openSource: 'అధికారిక ప్రకటన చూడండి',
      importantNoteTitle: 'కుటుంబాలకు ముఖ్య గమనిక',
      importantNoteBody:
        'ప్రయోజన మొత్తాలు పాలసీ నిబంధనలు మరియు అర్హతపై ఆధారపడి ఉంటాయి. మత్స్యకారుడు తప్పిపోయినంత మాత్రాన ప్రమాద బీమా క్లెయిమ్ ఆటోమేటిక్‌గా వర్తించదు. 120 / 180 రోజుల గడువులు ప్రమాద బీమా క్లెయిమ్ ప్రక్రియకు మాత్రమే వర్తిస్తాయి.',
      noSchemes: 'ప్రస్తుతం బ్యాకెండ్‌లో పథకాల వివరాలు అందుబాటులో లేవు.',
    },
    profile: {
      title: 'వినియోగదారు ప్రొఫైల్',
      subtitle: 'మీ భాషా ఎంపిక మరియు సంబంధిత కేసులను ఒకే చోట చూడటానికి ప్రొఫైల్ సృష్టించండి లేదా లోడ్ చేయండి.',
      activeProfileTitle: 'ప్రస్తుత ప్రొఫైల్',
      noProfileTitle: 'ఇంకా ప్రొఫైల్ సెట్ చేయలేదు',
      noProfileDesc: 'క్రింద కొత్త ప్రొఫైల్ సృష్టించండి లేదా బ్యాకెండ్ User ID ద్వారా పాత ప్రొఫైల్‌ను లోడ్ చేయండి.',
      createProfileTitle: 'కొత్త ప్రొఫైల్ సృష్టించండి',
      loadExistingTitle: 'User ID ద్వారా ప్రొఫైల్ లోడ్ చేయండి',
      loadPlaceholder: 'User ID నమోదు చేయండి (ఉదా: 1)',
      loadButton: 'ప్రొఫైల్ లోడ్ చేయండి',
      signOutButton: 'ప్రొఫైల్ మార్చండి / క్లియర్',
      userIdLabel: 'User ID',
      nameLabel: 'పూర్తి పేరు',
      namePlaceholder: 'మీ పేరు నమోదు చేయండి',
      phoneLabel: 'ఫోన్ నంబర్',
      phonePlaceholder: 'ఉదా: 9876543210',
      villageLabel: 'గ్రామం / హార్బర్',
      villagePlaceholder: 'గ్రామం లేదా హార్బర్ పేరు',
      districtLabel: 'జిల్లా',
      districtPlaceholder: 'జిల్లాను ఎంచుకోండి',
      preferredLangLabel: 'ఇష్టపడే భాష',
      memoryConsentLabel: 'సంభాషణ జ్ఞాపకానికి అనుమతి',
      memoryConsentDesc: 'సహాయ సెషన్లలో మీ ప్రాధాన్యతలను గుర్తుంచుకోవడానికి అనుమతి ఇవ్వండి.',
      createButton: 'ప్రొఫైల్ సృష్టించండి',
      creating: 'సృష్టిస్తోంది...',
      createdSuccess: 'ప్రొఫైల్ సృష్టించబడింది మరియు ఈ పరికరానికి లింక్ చేయబడింది.',
      loadedSuccess: 'బ్యాకెండ్ నుండి ప్రొఫైల్ లోడ్ అయింది.',
      associatedCasesTitle: 'సంబంధిత కేసులు',
      noAssociatedCases: 'ఈ ప్రొఫైల్‌కు ఇంకా ఏ కేసులు జతచేయబడలేదు.',
      refreshCases: 'కేసులను రిఫ్రెష్ చేయండి',
      nameRequiredError: 'ప్రొఫైల్ సృష్టించడానికి దయచేసి మీ పేరు నమోదు చేయండి.',
      invalidUserIdError: 'దయచేసి సరైన User ID సంఖ్యను నమోదు చేయండి.',
      localOnlyHint: 'తిరిగి వచ్చినప్పుడు మీ కేసులను సులభంగా చూడటానికి User ID ఈ బ్రౌజర్‌లో భద్రపరచబడుతుంది.',
    },
    weather: {
      navLabel: 'వాతావరణం',
      title: 'సముద్ర వాతావరణం & హెచ్చరికలు',
      subtitle: 'Open-Meteo వాతావరణ మరియు మెరైన్ APIల నుండి ప్రత్యక్ష అంచనా డేటా మరియు అధికారిక IMD / INCOIS హెచ్చరిక పోర్టల్‌లు.',
      useGps: 'నా GPS స్థానం',
      refresh: 'రిఫ్రెష్',
      locationLabel: 'తీరప్రాంతం / చేపల వేట ప్రాంతం',
      customGpsNote: 'మీ GPS స్థానం ఆధారంగా',
      gpsDenied: 'లొకేషన్ అనుమతి నిరాకరించబడింది. దయచేసి తీరప్రాంతాన్ని స్వయంగా ఎంచుకోండి.',
      gpsUnsupported: 'ఈ పరికరంలో GPS అందుబాటులో లేదు.',
      lastUpdated: 'చివరిగా నవీకరించబడింది',
      cachedBadge: 'క్యాష్ (≤15 నిమి)',
      liveBadge: 'ప్రత్యక్ష డేటా',
      currentConditions: 'ప్రస్తుత వాతావరణ పరిస్థితులు',
      marineConditions: 'సముద్ర పరిస్థితులు',
      temperature: 'గాలి ఉష్ణోగ్రత',
      humidity: 'తేమ',
      windSpeed: 'గాలి వేగం',
      windGusts: 'గాలి తీవ్రత (Gusts)',
      windDirection: 'గాలి దిశ',
      rainfall: 'వర్షపాతం',
      waveHeight: 'అలల ఎత్తు',
      wavePeriod: 'అలల సమయం (Period)',
      waveDirection: 'అలల దిశ',
      seaSurfaceTemp: 'సముద్ర ఉపరితల ఉష్ణోగ్రత',
      unavailable: 'అందుబాటులో లేదు',
      safetyTitle: 'అంచనా ఆధారిత సముద్ర భద్రతా సూచిక',
      safetySafe: 'తక్కువ ప్రమాద అంచనా — అధికారిక హెచ్చరికలు చూడండి',
      safetyCaution: 'జాగ్రత్త — మధ్యస్థ సముద్ర/వాతావరణ ప్రమాదం',
      safetyDangerous: 'ప్రమాదకరం — సముద్రంలోకి వెళ్లవద్దు',
      safetyUnknown: 'వాతావరణ డేటా అందుబాటులో లేదు',
      safetyReasons: 'ఈ స్థితికి కారణాలు',
      hourlyTitle: 'వచ్చే 24 గంటల అంచనా',
      dailyTitle: 'వచ్చే 7 రోజుల అంచనా',
      alertsTitle: 'అంచనా ఆధారిత సలహాలు & హెచ్చరికలు',
      noForecastAlerts: 'వచ్చే 24 గంటల్లో అధిక అలలు లేదా గాలి హెచ్చరికలు లేవు. అయినా IMD & INCOIS అధికారిక హెచ్చరికలను తనిఖీ చేయండి.',
      forecastAdvisoryTag: 'మోడల్ అంచనా సలహా (అధికారిక ప్రభుత్వ హెచ్చరిక కాదు)',
      officialSourcesTitle: 'అధికారిక ప్రభుత్వ హెచ్చరిక పోర్టల్‌లు (IMD / INCOIS / APSDMA)',
      officialLimitationTitle: 'అధికారిక హెచ్చరిక ఫీడ్ పరిమితి',
      openPortal: 'అధికారిక పోర్టల్ తెరవండి',
      errorLoad: 'ప్రస్తుతం ప్రత్యక్ష వాతావరణ డేటాను పొందలేకపోయాము. దయచేసి మళ్లీ ప్రయత్నించండి లేదా IMD/INCOIS చూడండి.',
      partialWarning: 'కొన్ని వాతావరణ వనరులు స్పందించలేదు:',
      recommendedAction: 'సూచించిన భద్రతా చర్య',
      validUntil: 'చెల్లుబాటు వరకు',
    },
    market: {
      navLabel: 'మార్కెట్ ధరలు',
      title: 'చేపల మార్కెట్ ధరలు & అమ్మక సహాయం',
      subtitle: 'తేదీతో కూడిన ధృవీకరించిన మార్కెట్ ధరలు (నకిలీ ధరలు లేవు), మార్కెట్ పోలిక, మరియు అంచనా అమ్మక విలువ లెక్కింపు.',
      tabPrices: 'మార్కెట్ ధరలు',
      tabCompare: 'ధరల పోలిక',
      tabEstimate: 'అమ్మక విలువ లెక్కింపు',
      tabSources: 'అధికారిక వనరులు',
      searchPlaceholder: 'చేప పేరు వెతకండి (రొయ్యలు, బొచ్చె, సూర)...',
      allSpecies: 'అన్ని రకాలు',
      allDistricts: 'అన్ని జిల్లాలు',
      allTypes: 'అన్ని ధరల రకాలు',
      refresh: 'రిఫ్రెష్ / సింక్',
      unavailableTitle: 'ప్రస్తుతం ధరల డేటా అందుబాటులో లేదు',
      unavailableBody: 'మీ ఫిల్టర్లకు సరిపోయే ధృవీకరించిన మార్కెట్ ధరల రికార్డులు ప్రస్తుతం లేవు. మత్స్య ఆసరా ఎప్పుడూ నకిలీ లేదా ఊహాజనిత ధరలను చూపించదు.',
      apiKeyMissingNote: 'లైవ్ AGMARKNET సింక్ కోసం బ్యాకెండ్‌లో DATA_GOV_IN_API_KEY అవసరం. ఈ లోపు క్రింది అధికారిక NFDB FMPIS పోర్టల్ చూడండి.',
      freshnessCurrent: 'తాజా (≤2 రోజులు)',
      freshnessRecent: 'ఇటీవలి (3–7 రోజులు)',
      freshnessHistorical: 'పాత డేటా (>7 రోజులు)',
      minPrice: 'కనిష్టం',
      maxPrice: 'గరిష్టం',
      modalPrice: 'మోడల్ / నివేదించిన ధర',
      priceDate: 'ధర తేదీ',
      source: 'మూలం',
      compareTitle: 'వివిధ మార్కెట్లలో ధరల పోలిక',
      compareHint: '7 రోజుల లోపు ఉన్న సమాన INR/kg రికార్డులను మాత్రమే పోలుస్తాము. రవాణా ఖర్చు, తాజాదనం మరియు వేలం పరిస్థితులు తుది ధరను ప్రభావితం చేస్తాయి.',
      compareButton: 'పోల్చండి',
      highestPrice: 'అత్యధిక ధర',
      lowestPrice: 'అత్యల్ప ధర',
      difference: 'ధరల తేడా',
      noComparable: 'ఈ రకానికి పోల్చడానికి ధృవీకరించిన రికార్డులు ఇంకా లేవు.',
      estimateTitle: 'అమ్మక సహాయం — అంచనా విలువ లెక్కింపు',
      estimateSpecies: 'చేప రకం',
      estimateQuantity: 'పట్టిన పరిమాణం',
      estimateUnit: 'కొలమానం (యూనిట్)',
      estimateButton: 'అంచనా లెక్కించండి',
      useGpsDistance: 'GPS దూరం చేర్చండి',
      estimatedGrossValue: 'అంచనా స్థూల విలువ',
      estimateOnlyBadge: 'అంచనా మాత్రమే — హామీ కాదు',
      noEstimateData: 'ఈ చేప రకానికి అంచనా లెక్కించేందుకు ధృవీకరించిన INR/kg ధరలు అందుబాటులో లేవు.',
      officialSourcesTitle: 'అధికారిక చేపల మార్కెట్ ధర వనరులు',
      openSource: 'పోర్టల్ తెరవండి',
      referenceMarketsTitle: 'ప్రధాన తీరప్రాంత మార్కెట్లు (సమయాలు స్థానికంగా నిర్ధారించుకోండి)',
      historyTitle: 'ధరల చరిత్ర',
      historyInsufficient: 'ట్రెండ్ చార్ట్ చూపించడానికి కనీసం 2 తేదీల ధర రికార్డులు అవసరం.',
    },
  },
};
