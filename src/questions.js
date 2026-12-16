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
      { id: 'q2', num: '02', type: 'long', rows: 3, text: 'Briefly describe your idea. What do you want the product to do?', placeholder: 'e.g. a booking site where customers pick a service and pay online' },
      {
        id: 'q3', num: '03', type: 'single',
        text: 'Is this a new project or an improvement to something that already exists?',
        options: ['New project', 'Redesign / rebuild', 'Add features to an existing product', 'Not sure']
      },
      { id: 'q4', num: '04', type: 'long', text: 'If something already exists, share its website link, app name or reference materials.', placeholder: 'Website link, app name, or the files you can share' },
      { id: 'q5', num: '05', type: 'long', text: 'Why are you starting this project now? What situation or need led to it?', placeholder: 'e.g. bookings come by phone and we keep losing them' },
      { id: 'q6', num: '06', type: 'long', text: 'Name three things you do NOT expect from this project. (This sets the boundary as much as the wishlist does.)' }
    ]
  },
  {
    num: '02',
    title: 'Users & the Problem',
    sub: 'Who it is for, and what it should solve.',
    questions: [
      {
        id: 'q7', num: '07', type: 'multi', other: true,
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
      { id: 'q8', num: '08', type: 'long', text: 'What is the main problem these users face today - and what do they use instead?', placeholder: 'e.g. customers cannot see availability, so they call and double bookings happen' },
      { id: 'q9', num: '09', type: 'long', text: 'What should users be able to accomplish using your product?', placeholder: 'e.g. customers book, staff manage the schedule, an admin runs reports' },
      {
        id: 'q10', num: '10', type: 'single',
        text: 'Will different types of users need different access or permissions?',
        options: ['Yes', 'No', 'Not sure']
      },
      { id: 'q11', num: '11', type: 'text', text: 'Who must approve the final result before launch?' },
      { id: 'q12', num: '12', type: 'text', text: 'Who else is affected but will not use the product? (e.g. finance, legal, support)' }
    ]
  },
  {
    num: '03',
    title: 'Features & Functionality',
    sub: 'What it should do.',
    questions: [
      {
        id: 'q13', num: '13', type: 'multi', other: true,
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
      { id: 'q14', num: '14', type: 'long', text: 'Describe the most important task a user should be able to complete. (Example: sign up, book a service, place an order.)', placeholder: 'e.g. book a slot in under a minute' },
      { id: 'q15', num: '15', type: 'long', text: 'Which features are essential for the first version? For each one: if it were not in v1, would you work around it, delay the launch, or cancel?' },
      { id: 'q16', num: '16', type: 'long', text: 'Which features can wait until after the first version is launched?', placeholder: 'e.g. loyalty points, a mobile app' },
      {
        id: 'q17', num: '17', type: 'single',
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
        id: 'q18', num: '18', type: 'multi',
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
        id: 'q19', num: '19', type: 'single',
        text: 'Do you have a logo, brand colors, fonts or design guidelines?',
        options: ['Yes - available to share', 'Some of these', 'No - need help creating them']
      },
      { id: 'q20', num: '20', type: 'long', text: 'Share links or names of websites/apps whose design or features you like. What do you like about them?', placeholder: 'e.g. airbnb.com - the booking flow feels effortless' },
      { id: 'q21', num: '21', type: 'long', text: 'Do you have any specific design requirements or things you do not want?', placeholder: 'e.g. calm and minimal, no dark patterns, brand colors must stay' }
    ]
  },
  {
    num: '05',
    title: 'Devices & Access',
    sub: 'Where and on what it will be used.',
    questions: [
      {
        id: 'q22', num: '22', type: 'multi',
        text: 'Where will users actually be when using it? Pick the main ones - is one platform acceptable for the first version?',
        options: ['Mobile phones', 'Tablets', 'Desktop / laptop', 'All screen sizes', 'Android app', 'iPhone / iPad app']
      },
      {
        id: 'q23', num: '23', type: 'single',
        text: 'Should the product work well on different screen sizes (responsive design)?',
        options: ['Yes', 'No', 'Not sure']
      },
      { id: 'q24', num: '24', type: 'text', text: 'Which languages should the product support?', placeholder: 'e.g. English, Hindi' },
      { id: 'q25', num: '25', type: 'long', text: 'Should users be able to access it from anywhere, or only within a specific organization/location?', placeholder: 'e.g. anywhere on the web, but only staff inside the office network can see reports' }
    ]
  },
  {
    num: '06',
    title: 'Content, Data & Integrations',
    sub: 'What goes in, and what it connects to.',
    questions: [
      {
        id: 'q26', num: '26', type: 'single',
        text: 'Who will provide the text, images, product details and other content?',
        options: ['Client will provide', 'Developer to create / arrange', 'Shared responsibility', 'Not sure']
      },
      { id: 'q27', num: '27', type: 'long', text: 'Will the product need to store or manage information? If yes, what kind?', placeholder: 'e.g. customers, bookings, payments' },
      {
        id: 'q28', num: '28', type: 'multi', other: true,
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
        id: 'q29', num: '29', type: 'single',
        text: 'Do you already have a domain name, hosting/server account or app-store account?',
        options: ['Yes - ready', 'Some are available', 'No - need guidance', 'Not sure']
      },
      { id: 'q30', num: '30', type: 'long', text: 'Are there any privacy, security or access requirements we should know about?', placeholder: 'e.g. GDPR, role-based access, data must stay in India' }
    ]
  },
  {
    num: '07',
    title: 'Timeline & Budget',
    sub: 'When you need it, and roughly what you can invest.',
    questions: [
      {
        id: 'q31', num: '31', type: 'single',
        text: 'When would you ideally like the project to be completed?',
        options: ['As soon as possible', 'Within 2-4 weeks', 'Within 1-3 months', 'More than 3 months', 'Flexible / no fixed deadline']
      },
      { id: 'q32', num: '32', type: 'long', text: 'Is there a fixed launch date or an important event connected to this project?', placeholder: 'e.g. we must launch before the festive season' },
      {
        id: 'q33', num: '33', type: 'single',
        text: 'Do you have an estimated budget range for this project?',
        options: ['Below ₹10,000', '₹10,000-₹25,000', '₹25,000-₹50,000', '₹50,000-₹1,00,000', 'Above ₹1,00,000', 'Prefer to discuss', 'Not decided yet']
      },
      {
        id: 'q34', num: '34', type: 'single',
        text: 'Is that budget approved, and who controls it?',
        options: ['Approved - I decide', 'Approved - someone else signs off', 'Pending sign-off', 'Not decided yet']
      },
      {
        id: 'q35', num: '35', type: 'single',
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
        id: 'q36', num: '36', type: 'multi',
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
        id: 'q37', num: '37', type: 'single',
        text: 'Who will manage the product after launch?',
        options: ['Client / own team', 'Developer / freelancer', 'Shared responsibility', 'Not decided']
      },
      { id: 'q38', num: '38', type: 'long', text: 'Six months after launch, which number should have moved for this to be a success - and how will you check it?', placeholder: 'e.g. bookings per week should double - measured from the admin dashboard' }
    ]
  },
  {
    num: '09',
    title: 'Final Notes',
    sub: 'Anything else, and sign-off.',
    questions: [
      { id: 'q39', num: '39', type: 'long', text: 'What are you most worried about going wrong?', placeholder: 'e.g. budget overrun, unclear scope, nobody using it' },
      { id: 'q40', num: '40', type: 'long', text: 'What have we not asked that we should?', placeholder: 'Anything you expected us to ask?' },
      { id: 'q41', num: '41', type: 'long', text: 'What is the single most important thing this product must achieve?', placeholder: 'e.g. fewer phone calls and no more double bookings' },
      { id: 'q42', num: '42', type: 'long', text: 'Is there anything else I should know before preparing the proposal or estimate?', placeholder: 'Anything that helps me estimate better' }
    ]
  }
];

export const allQuestions = sections.flatMap(s => s.questions);
