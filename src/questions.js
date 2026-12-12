export const sections = [
  {
    num: '01',
    title: 'About the Project',
    sub: 'What you want to build, and why now.',
    questions: [
      {
        id: 'q1', num: '01', type: 'multi', other: true,
        text: 'What would you like to create?',
        options: [
          'Business / informational website',
          'Online store / e-commerce',
          'Web application / dashboard',
          'Mobile application (Android / iOS)',
          'Internal business software / portal',
          'Booking / appointment platform',
          'Landing page / portfolio',
          'Automation / integration',
          'Redesign of an existing product'
        ]
      },
      { id: 'q2', num: '02', type: 'long', rows: 3, text: 'Briefly describe your idea. What do you want the product to do?' },
      {
        id: 'q3', num: '03', type: 'single',
        text: 'Is this a new project or an improvement to something that already exists?',
        options: ['New project', 'Redesign / rebuild', 'Add features to an existing product', 'Not sure']
      },
      { id: 'q4', num: '04', type: 'long', text: 'If something already exists, share its website link, app name or reference materials.' },
      { id: 'q5', num: '05', type: 'long', text: 'Why are you starting this project now? What situation or need led to it?' }
    ]
  },
  {
    num: '02',
    title: 'Users & the Problem',
    sub: 'Who it is for, and what it should solve.',
    questions: [
      {
        id: 'q6', num: '06', type: 'multi', other: true,
        text: 'Who will use this product?',
        options: [
          'General public / customers',
          'Business owners',
          'Employees / staff',
          'Members / subscribers',
          'Students / teachers',
          'Administrators',
          'A specific community or group'
        ]
      },
      { id: 'q7', num: '07', type: 'long', text: 'What is the main problem or difficulty these users face today?' },
      { id: 'q8', num: '08', type: 'long', text: 'What should users be able to accomplish using your product?' },
      {
        id: 'q9', num: '09', type: 'single',
        text: 'Will different types of users need different access or permissions?',
        options: ['Yes', 'No', 'Not sure']
      }
    ]
  },
  {
    num: '03',
    title: 'Features & Functionality',
    sub: 'What it should do.',
    questions: [
      {
        id: 'q10', num: '10', type: 'multi', other: true,
        text: 'Which features do you think the product should include? Select all that apply.',
        options: [
          'User registration / login',
          'User profiles',
          'Admin dashboard',
          'Search / filters',
          'Forms / data submission',
          'File or image uploads',
          'Notifications / email / SMS',
          'Chat / messaging',
          'Booking / scheduling',
          'Payments / subscriptions',
          'Products / services listing',
          'Cart / checkout',
          'Reports / analytics',
          'Location / maps',
          'Reviews / ratings',
          'Content management'
        ]
      },
      { id: 'q11', num: '11', type: 'long', text: 'Describe the most important task a user should be able to complete. (Example: sign up, book a service, place an order.)' },
      { id: 'q12', num: '12', type: 'long', text: 'Are there any must-have features that are essential for the first version?' },
      { id: 'q13', num: '13', type: 'long', text: 'Are there features that can be added later, after the first version is launched?' },
      {
        id: 'q14', num: '14', type: 'single',
        text: 'Do you need an admin or management area to control users, content, orders or data?',
        options: ['Yes', 'No', 'Not sure']
      }
    ]
  },
  {
    num: '04',
    title: 'Design & User Experience',
    sub: 'How it should look and feel.',
    questions: [
      {
        id: 'q15', num: '15', type: 'multi',
        text: 'What style or look do you prefer?',
        options: [
          'Simple and minimal',
          'Creative and colorful',
          'Premium / elegant',
          'Modern and professional',
          'Corporate / formal',
          'Friendly and playful',
          'Not sure - suggest a design'
        ]
      },
      {
        id: 'q16', num: '16', type: 'single',
        text: 'Do you have a logo, brand colors, fonts or design guidelines?',
        options: ['Yes - available to share', 'Some of these', 'No - need help creating them']
      },
      { id: 'q17', num: '17', type: 'long', text: 'Share links or names of websites/apps whose design or features you like. What do you like about them?' },
      { id: 'q18', num: '18', type: 'long', text: 'Do you have any specific design requirements or things you do not want?' }
    ]
  },
  {
    num: '05',
    title: 'Devices & Access',
    sub: 'Where and on what it will be used.',
    questions: [
      {
        id: 'q19', num: '19', type: 'multi',
        text: 'Where should people be able to use the product?',
        options: ['Mobile phones', 'Tablets', 'Desktop / laptop', 'All screen sizes', 'Android app', 'iPhone / iPad app']
      },
      {
        id: 'q20', num: '20', type: 'single',
        text: 'Should the product work well on different screen sizes (responsive design)?',
        options: ['Yes', 'No', 'Not sure']
      },
      { id: 'q21', num: '21', type: 'text', text: 'Which languages should the product support?' },
      { id: 'q22', num: '22', type: 'long', text: 'Should users be able to access it from anywhere, or only within a specific organization/location?' }
    ]
  },
  {
    num: '06',
    title: 'Content, Data & Integrations',
    sub: 'What goes in, and what it connects to.',
    questions: [
      {
        id: 'q23', num: '23', type: 'single',
        text: 'Who will provide the text, images, product details and other content?',
        options: ['Client will provide', 'Developer to create / arrange', 'Shared responsibility', 'Not sure']
      },
      { id: 'q24', num: '24', type: 'long', text: 'Will the product need to store or manage information? If yes, what kind?' },
      {
        id: 'q25', num: '25', type: 'multi', other: true,
        text: 'Does it need to connect with any existing services or tools?',
        options: [
          'Payment gateway',
          'Email service',
          'SMS / WhatsApp',
          'Google services',
          'Maps / location',
          'Social media',
          'Accounting / CRM software',
          'Existing website / database',
          'Not sure'
        ]
      },
      {
        id: 'q26', num: '26', type: 'single',
        text: 'Do you already have a domain name, hosting/server account or app-store account?',
        options: ['Yes - ready', 'Some are available', 'No - need guidance', 'Not sure']
      },
      { id: 'q27', num: '27', type: 'long', text: 'Are there any privacy, security or access requirements we should know about?' }
    ]
  },
  {
    num: '07',
    title: 'Timeline & Budget',
    sub: 'When you need it, and roughly what you can invest.',
    questions: [
      {
        id: 'q28', num: '28', type: 'single',
        text: 'When would you ideally like the project to be completed?',
        options: ['As soon as possible', 'Within 2-4 weeks', 'Within 1-3 months', 'More than 3 months', 'Flexible / no fixed deadline']
      },
      { id: 'q29', num: '29', type: 'long', text: 'Is there a fixed launch date or an important event connected to this project?' },
      {
        id: 'q30', num: '30', type: 'single',
        text: 'Do you have an estimated budget range for this project?',
        options: ['Below ₹10,000', '₹10,000-₹25,000', '₹25,000-₹50,000', '₹50,000-₹1,00,000', 'Above ₹1,00,000', 'Prefer to discuss', 'Not decided yet']
      },
      {
        id: 'q31', num: '31', type: 'single',
        text: 'Would you prefer the project to be delivered in stages (first version, then additional features)?',
        options: ['Yes', 'Open to recommendation', 'No']
      }
    ]
  },
  {
    num: '08',
    title: 'After Launch & Support',
    sub: 'What happens once it is live.',
    questions: [
      {
        id: 'q32', num: '32', type: 'multi',
        text: 'What support might you need after the product is launched?',
        options: [
          'Bug fixes',
          'Regular maintenance / updates',
          'New features',
          'Hosting / deployment support',
          'Training / handover',
          'Ongoing technical support',
          'Not sure yet'
        ]
      },
      {
        id: 'q33', num: '33', type: 'single',
        text: 'Who will manage the product after launch?',
        options: ['Client / own team', 'Developer / freelancer', 'Shared responsibility', 'Not decided']
      },
      { id: 'q34', num: '34', type: 'long', text: 'How will you know this project is successful? What result do you expect?' }
    ]
  },
  {
    num: '09',
    title: 'Final Notes',
    sub: 'Anything else, and sign-off.',
    questions: [
      { id: 'q35', num: '35', type: 'long', text: 'What is the single most important thing this product must achieve?' },
      { id: 'q36', num: '36', type: 'long', text: 'Is there anything else I should know before preparing the proposal or estimate?' }
    ]
  }
];

export const allQuestions = sections.flatMap(s => s.questions);
