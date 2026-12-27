/**
 * The six foundation lessons. Each step moves one message between two nodes of the diagram,
 * so the picture always shows the sentence next to it.
 */
export interface LessonStep {
  title: string
  text: string
  /** Something to remember or a real command to recognise. */
  note?: string
  from: number
  to: number
  label: string
  tone?: 'danger' | 'safe'
}
export interface QuizQuestion { question: string; options: string[]; answer: number; why: string }
export interface Lesson {
  id: string
  number: string
  title: string
  topics: string
  minutes: number
  /** The room where this lesson is practised. */
  lab: string
  nodes: string[]
  steps: LessonStep[]
  quiz: QuizQuestion[]
}

export const lessons: Lesson[] = [
  {
    id: 'computer-basics', number: '01', title: 'Computer & OS basics', topics: 'Processes · memory · files', minutes: 8, lab: 'linux-fundamentals',
    nodes: ['App', 'Kernel', 'Memory', 'Disk'],
    steps: [
      { title: 'A program is just a file until you run it', text: 'When you open an app, the operating system reads its file from disk and creates a process: a running copy with its own number, called a PID.', note: 'On Linux, ps aux lists every running process.', from: 0, to: 1, label: 'open' },
      { title: 'The kernel is the gatekeeper', text: 'Apps may not touch the hardware themselves. They ask the kernel, the core of the operating system, and the kernel decides whether that user is allowed.', note: 'This request is called a system call.', from: 1, to: 3, label: 'read file' },
      { title: 'Memory is fast and forgetful', text: 'The process works in memory (RAM). It is quick, but everything in it disappears when the power goes off. That is why investigators copy memory before they shut a machine down.', from: 3, to: 2, label: 'load' },
      { title: 'Each process has its own space', text: 'The kernel keeps processes apart, so your browser cannot read your password manager. Malware tries to break this rule by writing into another process. You will see that in the malware lab.', from: 0, to: 2, label: 'blocked', tone: 'danger' },
    ],
    quiz: [
      { question: 'What is a process?', options: ['A file on the disk', 'A running copy of a program', 'A type of memory'], answer: 1, why: 'The file on disk is the program. Once it runs, it is a process with its own PID.' },
      { question: 'Who decides if an app may read a file?', options: ['The app itself', 'The disk', 'The kernel'], answer: 2, why: 'Apps ask through a system call, and the kernel checks the permissions.' },
      { question: 'Why copy memory before switching off a hacked computer?', options: ['Memory is lost without power', 'It makes the disk faster', 'The disk is wiped at shutdown'], answer: 0, why: 'Running processes, connections and keys in RAM are gone after a shutdown.' },
    ],
  },
  {
    id: 'networking', number: '02', title: 'Networking fundamentals', topics: 'IP · DNS · ports · routing', minutes: 10, lab: 'subnetting-lab',
    nodes: ['Laptop', 'DNS', 'Router', 'Server'],
    steps: [
      { title: 'First, turn the name into a number', text: 'You type a name, but computers use IP addresses. Your laptop asks a DNS server: what is the address of shop.example?', note: 'nslookup shop.example does the same by hand.', from: 0, to: 1, label: 'who is shop.example?' },
      { title: 'DNS answers', text: 'The DNS server replies with the address. If an attacker can fake this answer, you end up on the wrong server without noticing.', from: 1, to: 0, label: '192.0.2.80' },
      { title: 'The router finds the way', text: 'The server is not in your local network, so the laptop hands the packet to its router. The subnet mask is how it knows what is local and what is not.', from: 0, to: 2, label: 'packet' },
      { title: 'The port picks the service', text: 'One server can run many services. The port number says which one you want: 443 for HTTPS, 22 for SSH, 53 for DNS.', note: 'An open port is a program waiting for a connection.', from: 2, to: 3, label: 'port 443' },
      { title: 'Three steps to connect', text: 'TCP opens every connection with SYN, SYN-ACK, ACK. Port scanners send only the first step and look at the reply.', from: 3, to: 0, label: 'SYN-ACK', tone: 'safe' },
    ],
    quiz: [
      { question: 'What does DNS do?', options: ['Encrypts traffic', 'Turns names into IP addresses', 'Blocks attackers'], answer: 1, why: 'DNS is the phone book of the network.' },
      { question: 'Which port does HTTPS normally use?', options: ['22', '53', '443'], answer: 2, why: '22 is SSH and 53 is DNS.' },
      { question: 'What is the first packet of a TCP connection?', options: ['SYN', 'ACK', 'FIN'], answer: 0, why: 'The handshake is SYN, SYN-ACK, ACK. FIN closes a connection.' },
    ],
  },
  {
    id: 'linux-essentials', number: '03', title: 'Linux essentials', topics: 'Shell · users · permissions', minutes: 9, lab: 'linux-mastery',
    nodes: ['You', 'Shell', 'sudo', 'System file'],
    steps: [
      { title: 'The shell runs your words', text: 'You type a command, the shell finds the matching program and starts it. Most servers have no desktop at all, only this.', note: 'command, options, target: ls -la /etc', from: 0, to: 1, label: 'ls -la' },
      { title: 'Every file has three sets of rights', text: 'Read, write and execute, for the owner, the group and everyone else. As numbers, read is 4, write is 2 and execute is 1.', note: 'chmod 600 secrets.txt: only the owner can read and write.', from: 1, to: 3, label: 'rw-------' },
      { title: 'Not your file? Permission denied', text: 'A normal user cannot read system secrets such as /etc/shadow. This is the kernel doing its job, not an error to work around.', from: 3, to: 1, label: 'denied', tone: 'danger' },
      { title: 'sudo lends you more power', text: 'sudo runs one command as root, the administrator, and writes it to a log. Give each person only the commands they need.', note: 'sudo -l shows what you are allowed to run.', from: 1, to: 2, label: 'sudo', tone: 'safe' },
    ],
    quiz: [
      { question: 'What does chmod 600 allow?', options: ['Everyone can read', 'Only the owner can read and write', 'Nobody can read'], answer: 1, why: '6 is read plus write for the owner. The two zeros give nothing to the group and others.' },
      { question: 'Which user can do everything on Linux?', options: ['root', 'guest', 'shell'], answer: 0, why: 'root is the administrator account.' },
      { question: 'Why is sudo safer than logging in as root?', options: ['It is faster', 'It is limited and logged per command', 'It needs no password'], answer: 1, why: 'You can restrict it to certain commands, and there is a record of who ran what.' },
    ],
  },
  {
    id: 'security-basics', number: '04', title: 'Cybersecurity basics', topics: 'CIA · threats · risk', minutes: 8, lab: 'soc-fundamentals',
    nodes: ['Threat', 'Weakness', 'Data', 'Control'],
    steps: [
      { title: 'What are we protecting?', text: 'Three things: confidentiality (only the right people see it), integrity (nobody changed it) and availability (it works when needed). Together they are called CIA.', from: 2, to: 2, label: 'C · I · A' },
      { title: 'A threat needs a weakness', text: 'A threat is someone or something that could do harm. It can only succeed through a weakness, such as an old version or a reused password.', from: 0, to: 1, label: 'looks for a gap', tone: 'danger' },
      { title: 'Risk is likelihood times impact', text: 'A weakness on a test server is not the same as one on the payroll database. Fix what is both likely and harmful first.', from: 1, to: 2, label: 'risk', tone: 'danger' },
      { title: 'Controls stand in the way', text: 'Controls prevent (a firewall), detect (an alert) or correct (a backup). Use several layers, because any single one can fail.', note: 'This is called defence in depth.', from: 3, to: 1, label: 'patch', tone: 'safe' },
    ],
    quiz: [
      { question: 'Ransomware encrypts the files of a hospital. What is lost first?', options: ['Availability', 'Integrity of the network', 'Nothing'], answer: 0, why: 'The files still exist but nobody can use them. If they were also copied, confidentiality is lost too.' },
      { question: 'Which weakness should be fixed first?', options: ['Hard to exploit, no important data', 'Easy to exploit, customer database', 'A spelling error in a menu'], answer: 1, why: 'Risk is likelihood times impact, and both are high there.' },
      { question: 'A SIEM alert is which kind of control?', options: ['Preventive', 'Detective', 'Corrective'], answer: 1, why: 'It tells you something happened. It does not stop it.' },
    ],
  },
  {
    id: 'web-architecture', number: '05', title: 'Web architecture', topics: 'HTTP · sessions · APIs', minutes: 9, lab: 'web-pentest',
    nodes: ['Browser', 'Web server', 'Session', 'Database'],
    steps: [
      { title: 'The browser asks, the server answers', text: 'Every page is a request and a response. A request has a method (GET, POST), a path and headers. The response has a status code: 200 fine, 403 forbidden, 404 not found.', from: 0, to: 1, label: 'GET /profile' },
      { title: 'HTTP forgets you every time', text: 'After you log in, the server creates a session and gives your browser a cookie. The browser sends it with every request, like a wristband.', note: 'HttpOnly and Secure protect a cookie from scripts and from plain HTTP.', from: 1, to: 2, label: 'who is this?' },
      { title: 'The server talks to the database', text: 'Your input often ends up in a query. If it is glued into the SQL text, an attacker can write their own query. Parameters keep data and code apart.', from: 1, to: 3, label: 'query' },
      { title: 'Never trust the browser', text: 'Anything in the browser can be changed: hidden fields, cookies, buttons. The server must check every time that this user may see this record.', from: 0, to: 3, label: 'user/8 ?', tone: 'danger' },
    ],
    quiz: [
      { question: 'Which status code means you are not allowed?', options: ['200', '403', '404'], answer: 1, why: '404 means the page was not found.' },
      { question: 'Why does a site use a session cookie?', options: ['HTTP does not remember who you are', 'It makes pages load faster', 'It encrypts your password'], answer: 0, why: 'Each request stands alone, so the cookie links it to your login.' },
      { question: 'Where must access checks run?', options: ['In the browser', 'On the server', 'In the CSS'], answer: 1, why: 'A visitor can change everything in their own browser.' },
    ],
  },
  {
    id: 'security-tooling', number: '06', title: 'Security tooling', topics: 'Nmap · Wireshark · ethics', minutes: 8, lab: 'network-enumeration',
    nodes: ['You', 'Permission', 'Target', 'Report'],
    steps: [
      { title: 'Permission comes first', text: 'Scanning a system you do not own can be a crime, even if you change nothing. A tester works from a signed document that lists the targets, dates and limits.', note: 'No written permission, no scan.', from: 0, to: 1, label: 'signed scope', tone: 'safe' },
      { title: 'Nmap asks: who is there?', text: 'Nmap finds live machines, then open ports, then versions. Start gently: a careless scan can disturb old printers and medical devices.', note: 'nmap -sn finds hosts. nmap -sV reads versions.', from: 1, to: 2, label: 'nmap -sV' },
      { title: 'Wireshark shows the conversation', text: 'It records packets so you can read them one by one. It also shows other people’s traffic, so capture only what you are allowed to see.', from: 2, to: 0, label: 'packets' },
      { title: 'The report is the real product', text: 'Write what you found, how you know, what it means and how to fix it. Found something by accident? Tell the owner privately and give them time to fix it.', note: 'This is called responsible disclosure.', from: 0, to: 3, label: 'finding', tone: 'safe' },
    ],
    quiz: [
      { question: 'You want to scan a friend’s website. What do you need?', options: ['A fast connection', 'Written permission from the owner', 'Nothing, scanning is harmless'], answer: 1, why: 'And the hosting company may have its own rules as well.' },
      { question: 'What does nmap -sn do?', options: ['Finds live hosts without scanning ports', 'Breaks into a host', 'Reads encrypted traffic'], answer: 0, why: 'It is host discovery only.' },
      { question: 'You find a leak by accident. What now?', options: ['Post it online', 'Download everything as proof', 'Tell the owner privately'], answer: 2, why: 'Take no more data than needed to describe the problem, and let the owner fix it.' },
    ],
  },
]

export const findLesson = (id: string | undefined) => lessons.find(lesson => lesson.id === id)
