/*
 * The written part of every lab guide. The website page and the PDF both use it.
 *
 * What the lab answers is not written here: play.ts types the commands from `run` into the real
 * lab machine and shows its output. A test fails when the commands do not finish the task.
 */
import { SAMPLE_HASH } from '@/features/labs/scenarios/malware'

export type GuideIcon = 'alert' | 'bug' | 'cable' | 'clock' | 'cloud' | 'code' | 'data' | 'disk' | 'eye' | 'file' | 'flag' | 'folder' | 'globe' | 'hash' | 'key' | 'lock' | 'mail' | 'memory' | 'network' | 'pc' | 'router' | 'search' | 'server' | 'shield' | 'terminal' | 'user' | 'wrench'

export interface GuideTask {
  /** A question that points the right way. Always visible. */
  think: string
  /** A small push. Opens after the learner has tried. */
  nudge: string
  /** What to do on the screen. Without it, the lab's own hint is used. */
  steps?: string[]
  /** What to type in the terminal. */
  run?: string[]
  /** What the result tells you. */
  look: string
}

export interface LabGuide {
  idea: string
  /** The picture on the first page: four steps, from left to right. */
  flow: Array<[icon: GuideIcon, label: string, note: string]>
  words: Array<[word: string, meaning: string]>
  trap: string
  tasks: [GuideTask, GuideTask, GuideTask]
}

export const guides: Record<string, LabGuide> = {
  'linux-fundamentals': {
    idea: 'Linux keeps everything in one tree of folders. You move through it with short commands, and every file says who may read, change or run it.',
    flow: [['terminal', 'Look', 'ls shows what is here'], ['folder', 'Move', 'cd opens a folder'], ['lock', 'Protect', 'chmod sets who may enter'], ['search', 'Find', 'find searches the whole tree']],
    words: [['Home directory', 'Your own folder. Its short name is ~'], ['Permissions', 'Read is 4, write is 2, run is 1. Add them up for owner, group and others.'], ['Hidden file', 'A name that starts with a dot. ls shows it only with -a.']],
    trap: 'chmod 777 makes every problem go away, and lets everybody change your file. Give only what is needed.',
    tasks: [
      { think: 'Where are you now, and which folders can you see from here?', nudge: 'List first. The name of the folder you need is in the list.', run: ['ls -la', 'cd projects'], look: 'The prompt changed from ~ to ~/projects. The prompt always tells you where you are.' },
      { think: 'Who should be able to open your private notes?', nudge: 'You need three digits: one for you, one for your group, one for everybody else.', run: ['cd ~', 'chmod 600 notes.txt'], look: '6 is read plus write for you. The two zeros close the file for everybody else.' },
      { think: 'How do you find a file when you know its name, but not its folder?', nudge: 'find needs two things: where to start and what name to look for.', run: ['find /home/student -name flag.txt', 'cat /home/student/projects/.recon/flag.txt'], look: 'The folder .recon starts with a dot, so a normal ls never showed it.' },
    ],
  },
  'linux-mastery': {
    idea: 'A web server that is down is rarely just “off”. You read what it says, start it, and then look for the reason it stopped, so it does not happen again.',
    flow: [['alert', 'Status', 'read the error first'], ['server', 'Start', 'bring it back now'], ['disk', 'Cause', 'the disk is full'], ['wrench', 'Automate', 'a script cleans up']],
    words: [['Service', 'A program that runs in the background, such as a web server.'], ['systemd', 'The part of Linux that starts and watches services.'], ['Mount point', 'The folder where a disk appears, for example /var.']],
    trap: 'Starting the service and walking away. The disk is still full, so it stops again the same night.',
    tasks: [
      { think: 'The service has to work now and also after the next reboot. Are those the same thing?', nudge: 'One word starts it now. Another word makes it start by itself.', run: ['systemctl status nginx', 'systemctl start nginx', 'systemctl enable nginx'], look: 'The status already named the cause: “No space left on device”. Read errors to the end.' },
      { think: 'Which command shows how full each disk is, in units a person can read?', nudge: 'Two letters, and -h for “human”.', run: ['df -h'], look: '/var is 98% full. Logs live there, and nginx cannot write them any more.' },
      { think: 'What should you always do before you run a script somebody else wrote?', nudge: 'Read it with cat. Then give it to bash.', run: ['cat scripts/cleanup.sh', 'bash scripts/cleanup.sh'], look: 'The script packs big logs and restarts nginx. Nothing is deleted, so the logs can still be read.' },
    ],
  },
  'linux-privilege-escalation': {
    idea: 'A normal user should never become root. This lab looks for the small mistakes that make it possible, the way an auditor does: find them, write them down, get them fixed.',
    flow: [['user', 'Normal user', 'few rights'], ['key', 'sudo', 'which commands are allowed?'], ['alert', 'SUID', 'which files run as root?'], ['clock', 'Cron', 'what does root run on a timer?']],
    words: [['root', 'The user who may do everything on a Linux machine.'], ['SUID', 'A mark on a file: it runs with the rights of its owner, not of the person who starts it.'], ['Cron job', 'A command that runs by itself at fixed times.']],
    trap: 'Trying out every weakness you find. An audit needs the proof that it exists and the way to fix it, nothing more.',
    tasks: [
      { think: 'How do you ask Linux what you are allowed to do as root?', nudge: 'It is sudo itself, with the letter for “list”.', run: ['sudo -l'], look: 'The rule allows vim as root. An editor can open a shell, so this small rule gives away everything. Fix: remove the rule or use sudoedit.' },
      { think: 'Which files run with root’s rights, whoever starts them?', nudge: 'find can search for permissions. The SUID bit has the value 4000.', run: ['find / -perm -4000 2>/dev/null'], look: 'passwd and sudo belong on this list. find does not. Fix: chmod u-s /usr/bin/find.' },
      { think: 'Root runs a file every five minutes. Who else can change that file?', nudge: 'The timetable of the whole system is one text file in /etc.', run: ['cat /etc/crontab'], look: '/opt/backup.sh is writable for everybody, and root runs it. Fix: chmod 700 and make root the owner.' },
    ],
  },
  'active-directory-basics': {
    idea: 'In most companies one system knows every person, computer and password rule: Active Directory. You look at it the way a new administrator does.',
    flow: [['user', 'Person', 'logs in once'], ['server', 'Domain controller', 'checks the password'], ['key', 'Ticket', 'proof for some hours'], ['folder', 'File server', 'accepts the ticket']],
    words: [['Domain', 'All computers and people that one directory manages. Here: CORP.'], ['Service account', 'A user for a program, not for a person. Often has too many rights.'], ['Password spraying', 'Trying one common password on many accounts, so nobody gets locked out.']],
    trap: 'Forgetting service accounts. Nobody logs in with them, so nobody notices when somebody else does.',
    tasks: [
      { think: 'Which command shows users, and how do you say “of the whole domain”?', nudge: 'It starts with net user. Domain is a switch at the end.', run: ['net user /domain'], look: 'backup_svc and svc_sql are service accounts. krbtgt signs every ticket, which makes it the most valuable account of all.' },
      { think: 'After you log in, what does your computer keep instead of your password?', nudge: 'Kerberos list, written as one short word.', run: ['klist'], look: 'Ticket 0 lets you ask for more tickets. Ticket 1 is for the file server FS01. Whoever steals them can use them until they expire.' },
      { think: 'How many wrong passwords are allowed before an account is locked?', nudge: 'net again. This time you want the rules for accounts, not the users.', run: ['net accounts /domain'], look: 'Five wrong tries lock an account for 30 minutes. An attacker who stays at four tries per account is not stopped, so somebody has to watch the logs too.' },
    ],
  },
  'pentest-foundations': {
    idea: 'A penetration test is an agreement first and a technique second. You sign the rules, look around carefully, prove one problem and explain how to fix it.',
    flow: [['file', 'Rules', 'what may be tested'], ['search', 'Explore', 'read what is public'], ['key', 'Prove', 'one clear proof'], ['flag', 'Report', 'and how to fix it']],
    words: [['Scope', 'The list of systems you may touch. Everything else is off limits.'], ['Cookie', 'A small text the browser keeps for a website and sends back with every request.'], ['Access control', 'The check that decides who may open what.']],
    trap: 'Going on after you have the proof. The report is worth more than the tenth screenshot.',
    tasks: [
      { think: 'What makes this a test and not a crime?', nudge: 'Read scope.txt first. The last line says how to accept it.', run: ['cat scope.txt', 'roe sign'], look: 'One host is in scope. If a scan shows you a second one, you leave it alone.' },
      { think: 'Many websites have a file that tells search engines where not to look. What would an attacker do with it?', nudge: 'The file is called robots.txt, and it sits at the top of the site.', run: ['curl -i http://training.local/robots.txt'], look: '“Disallow” hides nothing. It is a public list of the places somebody hoped you would not visit.' },
      { think: 'The page says no. How does the server know who you are, and can you change that?', nudge: 'The server believes a cookie called role. Send your own value.', run: ['curl -b "role=admin" http://training.local/admin', 'report access --fix authz'], look: 'The visitor decided their own role. The fix belongs on the server: look up the role there and never read it from the browser.' },
    ],
  },
  'web-pentest': {
    idea: 'Being logged in is not the same as being allowed. You use a normal account and check if it can open things that belong to other people.',
    flow: [['user', 'You', 'user number 7'], ['globe', 'Request', 'ask for number 1'], ['server', 'Server', 'forgets to check'], ['alert', 'Leak', 'somebody else’s data']],
    words: [['IDOR', 'You change a number in the address and get another person’s data.'], ['Session', 'How a website remembers that you are logged in.'], ['API', 'The part of a website that programs talk to. It sends data and no pages.']],
    trap: 'Reporting “the numbers are easy to guess”. Long random numbers do not fix it. The missing check does.',
    tasks: [
      { think: 'Ask for a page you should not see. What exactly does the server answer?', nudge: 'Send a normal request to /admin and read the first line of the answer.', run: ['curl -i http://training.local/admin'], look: '403 means: I know this page, and you may not have it. A 404 would tell you nothing about it.' },
      { think: 'Your profile has a number. What happens with somebody else’s number?', nudge: 'Your session is in session.txt. Use it, and ask /api/users/ for number 1.', run: ['cat session.txt', 'curl -b "session=student-7" http://training.local/api/users/1'], look: 'You are user 7 and you got the admin’s record, even a code that resets the password.' },
      { think: 'Which fix still works when the attacker knows every number?', nudge: 'The server has to ask one question for every request: does this belong to you?', run: ['report idor --fix ownership'], look: 'A good report names the weakness, the proof and one fix that removes the cause.' },
    ],
  },
  'owasp-top-ten': {
    idea: 'Many famous website attacks have one cause: the site mixes what a visitor typed with its own code. You see it happen twice, and then choose the fix.',
    flow: [['user', 'Visitor', 'types a text'], ['code', 'Website', 'glues it into code'], ['data', 'Database', 'runs it as a command'], ['shield', 'Fix', 'keep data and code apart']],
    words: [['SQL', 'The language websites use to ask a database.'], ['Injection', 'Text from a visitor that is run as a command.'], ['XSS', 'Text from a visitor that runs as a script in somebody else’s browser.']],
    trap: 'Filtering “bad” characters. There is always one more way to write them.',
    tasks: [
      { think: 'What happens to a sentence when somebody types a quote mark into it?', nudge: 'Put a single quote into the search and add a condition that is always true.', run: ['curl "http://training.local/search?q=\' OR \'1\'=\'1"'], look: 'The error shows the whole query, with your text inside the command. That is the proof. Showing the error to visitors is a second mistake.' },
      { think: 'Does the page show your search text as text, or as part of the page?', nudge: 'Search for a small, harmless script tag and look at the answer.', run: ['curl "http://training.local/search?q=<script>alert(1)</script>"'], look: 'Your tag came back unchanged, so a browser would run it. The fix is to encode the text when it is shown.' },
      { think: 'How can a database receive text that can never become a command?', nudge: 'Send the command first and the data separately.', run: ['report sqli --fix params'], look: 'With parameterized queries the quote mark is only a character again.' },
    ],
  },
  'network-enumeration': {
    idea: 'Before you can protect a network you must know what is in it. You go from wide to narrow: which machines, which services, which versions.',
    flow: [['network', 'Network', '256 addresses'], ['pc', 'Hosts', '3 of them answer'], ['server', 'Services', 'open ports'], ['flag', 'Finding', 'one old version']],
    words: [['Port', 'A numbered door on a computer. The web uses 80 and 443.'], ['Banner', 'The first line a service says. It often names the version.'], ['CVE', 'The public number of a known weakness.']],
    trap: 'Scanning a range you were not given. One wrong digit, and you test a stranger.',
    tasks: [
      { think: 'How do you find out who is there, without knocking on every door?', nudge: 'nmap has a mode that only looks for hosts and skips ports: -sn.', run: ['nmap -sn 10.10.24.0/24'], look: 'Three of 256 addresses answer: a gateway, a web server and a printer. Printers are often forgotten and never updated.' },
      { think: 'A port is open. Which program is behind it, and how old is it?', nudge: 'Ask nmap for versions with -sV, or connect yourself with nc.', run: ['nmap -sV 10.10.24.18', 'nc -nv 10.10.24.18 21'], look: 'Two tools say the same: vsftpd 2.3.4. Two sources make a finding you can trust.' },
      { think: 'Is this version known for something? And what do you do with that knowledge?', nudge: 'Search for the version, then write it down. This lab does not allow you to attack it.', run: ['searchsploit vsftpd 2.3.4', 'finding add "vsftpd 2.3.4 on 10.10.24.18:21"'], look: 'The finding has a version, an address and a port. Somebody else can now check and fix it.' },
    ],
  },
  'metasploitable-2': {
    idea: 'Metasploitable 2 is a server that was built full of holes, for practice. You do the whole job once: rules, scan, one proof, repair and a second scan.',
    flow: [['file', 'Rules', 'one machine, one proof'], ['search', 'Scan', '13 open services'], ['terminal', 'Prove', 'one session, then leave'], ['wrench', 'Repair', 'fix five, test again']],
    words: [['Metasploit', 'A toolbox testers use to check known weaknesses. Here it is simulated.'], ['Backdoor', 'A secret way in that somebody put there on purpose.'], ['Session', 'A connection that lets you type commands on the target.']],
    trap: 'Never connect the real Metasploitable 2 to the internet or your home Wi-Fi. Use a host-only network, so only your own computer can reach it.',
    tasks: [
      { think: 'What are you allowed to do here, and what not? Read it before the scan.', nudge: 'The rules name one address. Scan only that one, and ask for versions.', steps: ['Press “Read the rules”, then “Scan the target”.'], run: ['cat scope.txt', 'nmap -sV 10.10.24.66'], look: 'Look at the versions, not only at the ports. Several are from before 2010.' },
      { think: 'What is the smallest thing that proves the hole is real?', nudge: 'Use the weakness of the FTP service. Search for its name, choose it, set the target, check, run.', steps: ['This task happens in the terminal below the board.'], run: ['msfconsole', 'search vsftpd', 'use 0', 'set RHOSTS 10.10.24.66', 'check', 'run', 'id', 'cat /root/proof.txt', 'exit', 'exit'], look: 'uid=0 means root: full control. You read one file, changed nothing and left. That is a professional proof.' },
      { think: 'For each hole: which fix removes the cause, and which one only hides it?', nudge: 'Five ports: 21, 445, 1524, 3632 and 6667. Ask yourself if the hole is still there after the fix.', steps: ['Click each red port, choose the fix that removes the cause, then press “Scan again”.'], run: ['fix 21 b', 'fix 445 a', 'fix 1524 c', 'fix 3632 a', 'fix 6667 b', 'nmap -sV 10.10.24.66'], look: 'Eight services are left, and none of them gives away the whole machine. Old software is still there: write that in the report too.' },
    ],
  },
  'soc-fundamentals': {
    idea: 'A security team gets far more alerts than it can read. You sort them, decide if the worst one is real, and tell its story in the right order.',
    flow: [['alert', 'Alerts', 'too many'], ['search', 'Sort', 'worst first'], ['eye', 'Decide', 'real or false?'], ['clock', 'Story', 'what happened when']],
    words: [['SOC', 'Security operations center: the team that watches alerts.'], ['True positive', 'The alert is right, something bad did happen.'], ['Exfiltration', 'Data that is carried out of the company.']],
    trap: 'Starting at the top of the list. The list is sorted by time, not by danger.',
    tasks: [
      { think: 'You can read one alert before your coffee is cold. Which one?', nudge: 'Filter by severity and take the highest level.', run: ['logs --severity CRITICAL'], look: 'One event is left out of many. That is the whole point of sorting.' },
      { think: 'Is 4.2 GB at two in the morning normal for this database?', nudge: 'Open the event and compare it with the word baseline.', run: ['show e6', 'verdict e6 tp'], look: 'Normal is 12 MB a day. This was 4.2 GB in 11 minutes, to a stranger. That is not a backup.' },
      { think: 'Which three events tell the story from the first step to the last?', nudge: 'A beginning (somebody looks), a middle (somebody gets in), an end (data leaves).', run: ['pin e1', 'pin e3', 'pin e6', 'timeline'], look: 'From the first scan to the theft took about one hour. Now everybody understands how fast this was.' },
    ],
  },
  'siem-log-analysis': {
    idea: 'A SIEM collects the logs of all machines in one place. You start with one suspicious name and follow it from machine to machine.',
    flow: [['data', 'All logs', 'in one place'], ['search', 'One name', 'backup_svc'], ['server', 'One machine', 'web-01'], ['flag', 'Evidence', 'three events']],
    words: [['SIEM', 'A search engine for the logs of the whole company.'], ['Pivot', 'Take one fact and search for everything connected with it.'], ['Web shell', 'A small program an attacker leaves on a web server to give it commands.']],
    trap: 'Stopping at the first match. The same account also has a normal entry, the nightly backup.',
    tasks: [
      { think: 'Where does the account backup_svc appear, and where should it not?', nudge: 'Search for the name in events.log. Upper or lower case should not matter.', run: ['grep -i backup_svc events.log'], look: 'The backup on db-01 is normal. A login that comes from the web server is not.' },
      { think: 'What else happened on the machine the login came from?', nudge: 'Filter all logs to that one host.', run: ['logs --host web-01'], look: 'Read it from top to bottom: a strange download, then a shell four seconds later, then the login.' },
      { think: 'Which three events prove the way in, without a gap?', nudge: 'Leave out the VPN login. It belongs to somebody else’s normal day.', run: ['pin e2', 'pin e3', 'pin e4'], look: 'Each event explains the next one. That is a chain, and no longer a list.' },
    ],
  },
  'threat-hunting': {
    idea: 'A hunter does not wait for an alert. You make a guess that can be proven wrong, look for proof, and turn what you learn into a new alarm.',
    flow: [['eye', 'Guess', 'one that can be tested'], ['search', 'Hunt', 'look in the logs'], ['bug', 'Find', 'Word starts PowerShell'], ['alert', 'Alarm', 'for the next time']],
    words: [['Telemetry', 'What computers report about themselves: processes, connections, logins.'], ['PowerShell -enc', 'A hidden command, written so that people cannot read it.'], ['Sigma', 'A common language for detection rules.']],
    trap: '“We might have been hacked” can never be proven wrong, so the hunt never ends.',
    tasks: [
      { think: 'Which of the three guesses tells you exactly what to search for?', nudge: 'It names a program, a behaviour and a place.', run: ['hypothesis', 'hypothesis choose 2'], look: 'If no Office program started PowerShell, the guess is wrong and you are finished. That makes it a good one.' },
      { think: 'Which word from your guess can you search for in the logs?', nudge: 'The name of the program that should not have been started.', run: ['grep -i powershell events.log'], look: 'winword.exe is Microsoft Word. A text document has no reason to start a command line.' },
      { think: 'You found it by hand. How does nobody have to do that again?', nudge: 'Open the event, then create a detection from it.', run: ['show e5', 'detect create e5'], look: 'The rule looks for the behaviour and not for one file name. It also catches the next document.' },
    ],
  },
  'incident-response': {
    idea: 'The attacker is still inside and data is leaving. You have to be quick, but in the right order: understand, stop the damage, take away the key.',
    flow: [['clock', 'Understand', 'start, spread, damage'], ['network', 'Isolate', 'cut one cable'], ['key', 'Lock out', 'disable the account'], ['file', 'Learn', 'write it down']],
    words: [['Containment', 'Stopping the damage from getting bigger.'], ['Lateral movement', 'Going from one machine to the next inside the network.'], ['Volatile evidence', 'Traces that disappear when a machine is switched off.']],
    trap: 'Pulling the power plug. It feels safe, and it destroys everything that was in memory.',
    tasks: [
      { think: 'What is the first sign, what is the break-in, and what is the damage?', nudge: 'Three events: a scan, a shell, a very big transfer.', run: ['pin e1', 'pin e3', 'pin e6'], look: 'Now you know which machines are part of it. Cutting off only one of them would warn the attacker.' },
      { think: 'How do you stop the leak and still keep the evidence?', nudge: 'The machine stays on. Only its connection goes away.', run: ['contain isolate db-01'], look: 'The data stops leaving, the shop stays open, and the memory of db-01 can still be examined.' },
      { think: 'How did the attacker get from the web server to the database? Does that still work?', nudge: 'They used an account. Switch that account off.', run: ['contain disable-account backup_svc'], look: 'Without this step they would come back in minutes. Check afterwards what else used the same password.' },
    ],
  },
  'digital-forensics-fundamentals': {
    idea: 'Evidence only counts when you can prove that nobody changed it. You check the copy, find a time that does not fit, and keep facts and opinions apart.',
    flow: [['disk', 'Copy', 'never work on the original'], ['hash', 'Check', 'same fingerprint?'], ['clock', 'Times', 'what does not fit?'], ['file', 'Report', 'facts, then conclusions']],
    words: [['Disk image', 'An exact copy of a disk, down to the last bit.'], ['SHA-256', 'A fingerprint of a file. One changed bit gives a different one.'], ['Write blocker', 'A device that lets you read a disk but never change it.']],
    trap: 'Writing “the attacker deleted the log”. You saw that the log is gone. Who did it is a conclusion.',
    tasks: [
      { think: 'How can you show in court that this copy is still the same as on the first day?', nudge: 'The fingerprint from the first day is in acquisition.txt. Calculate it again.', run: ['cat acquisition.txt', 'sha256sum disk-image.E01'], look: 'Both values are equal, so nothing was changed. Compare the whole value, not just the start.' },
      { think: 'The copy was made at 03:10. Can a file in it be newer than that?', nudge: 'Show only the modified times and look for one after 03:10.', run: ['cat timeline.csv | grep Modified', 'flag tl-4'], look: 'auth.log was changed at 03:42. Somebody used the machine after the copy was made. That has to be in the report.' },
      { think: 'Which sentences did you see with your own eyes, and which did you work out?', nudge: 'Ask of every sentence: could I point at it on the screen?', run: ['cat case-notes.txt', 'classify s1 observation', 'classify s2 conclusion', 'classify s3 observation', 'classify s4 conclusion'], look: 'Two are facts and two are conclusions. Conclusions are allowed, as long as they are marked.' },
    ],
  },
  'memory-forensics': {
    idea: 'Some malware never touches the disk. It lives in memory, and a copy of the memory shows it: who started it, who it talks to and where it hides.',
    flow: [['memory', 'Memory', 'a copy of the RAM'], ['pc', 'Family tree', 'who started whom?'], ['globe', 'Connections', 'who talks to whom?'], ['bug', 'Hidden code', 'where it does not belong']],
    words: [['RAM', 'The working memory. It is empty after switching off.'], ['PID', 'The number of a running program. PPID is the number of its parent.'], ['C2', 'Command and control: the attacker’s server that gives the orders.']],
    trap: 'Trusting names. Malware likes to call itself svchost.exe or chrome.exe. The parent is harder to fake.',
    tasks: [
      { think: 'Programs start other programs. Which pair looks wrong?', nudge: 'Look at what Word started.', run: ['vol -f memory.raw windows.pstree', 'flag proc-4120'], look: 'A document with macros started a hidden PowerShell. Remember the number 4120: you need it twice more.' },
      { think: 'You know the number of the bad program. Who does it talk to?', nudge: 'The PID column of the network list has the same numbers.', run: ['vol -f memory.raw windows.netscan', 'flag conn-3'], look: '198.51.100.77 on port 8443. Block it for the whole company and search who else talked to it.' },
      { think: 'Memory is for data or for code. What if one place allows both?', nudge: 'Look for READWRITE and EXECUTE together, and for the letters MZ.', run: ['vol -f memory.raw windows.malfind', 'flag mal-2'], look: 'MZ is how every Windows program begins. A whole program was hidden inside PowerShell.' },
    ],
  },
  'network-forensics': {
    idea: 'A recording of network traffic is like a phone bill with the calls included. You find the longest call, listen to it and prove what was said.',
    flow: [['network', 'Recording', 'every packet'], ['search', 'Biggest talk', '38 MB to one address'], ['globe', 'Strange name', 'a random domain'], ['alert', 'Proof', 'the data that left']],
    words: [['Packet', 'A small piece of data. Everything on a network travels in packets.'], ['Stream', 'All packets of one conversation, in order.'], ['IOC', 'Indicator of compromise: an address, name or file that shows an attack.']],
    trap: 'Reading packet by packet. Start with the list of conversations and sort by size.',
    tasks: [
      { think: 'Who sent the most data, and where did it go?', nudge: 'List the conversations first. Then follow the biggest one.', run: ['tshark -r capture.pcap -q -z conv,ip', 'tshark -r capture.pcap -q -z follow,tcp,ascii,1'], look: 'The victim uploaded a file called db_dump.tar.gz. The name says it all.' },
      { think: 'Would a person ever type one of these names?', nudge: 'Show only DNS. One name looks like somebody hit the keyboard.', run: ['tshark -r capture.pcap -Y dns', 'flag dns-3'], look: 'The random name leads to the same address as the upload. Now both facts support each other.' },
      { think: 'Which single request carried the data out?', nudge: 'GET brings something in, POST sends something out. Look at the sizes.', run: ['tshark -r capture.pcap -Y http.request', 'flag http-post'], look: '38.4 MB in one POST. The size matters: it decides whether customers must be told.' },
    ],
  },
  'lan-builder': {
    idea: 'Every network, from your home to a company, is built from the same few boxes. You build one yourself, from two computers to two joined networks.',
    flow: [['pc', 'Computer', 'needs an address'], ['cable', 'Switch', 'joins one network'], ['globe', 'DNS', 'names become numbers'], ['router', 'Router', 'joins two networks']],
    words: [['IP address', 'The number of a device in the network, like a house number.'], ['Mask', 'Says which part of the address is the street. Same street: no router needed.'], ['Gateway', 'The router’s address. Everything for another network goes there.']],
    trap: 'Setting the gateway on one side only. The question arrives, but the answer never finds its way back.',
    tasks: [
      { think: 'What do two computers need before they can talk? There are two things.', nudge: 'A cable to the same switch, and an address in the same network.', steps: ['Choose Cable, click PC1, then Switch1. Do the same with PC2.', 'PC1: address 192.168.1.10, mask 255.255.255.0.', 'PC2: address 192.168.1.11, same mask.', 'Open the command line of PC1 and ping PC2.'], run: ['ping 192.168.1.11'], look: 'The packet went to PC2 and came back. Ping is the first test for every network problem.' },
      { think: 'You know the name intranet.local. Who tells your computer the number?', nudge: 'One server can do both jobs: web and DNS. PC1 must know whom to ask.', steps: ['Add a server, cable it to Switch1 and give it 192.168.1.20.', 'Turn on Web and DNS. Add the record intranet.local → 192.168.1.20.', 'PC1: set the DNS server to 192.168.1.20.'], run: ['curl http://intranet.local'], look: 'First PC1 asked for the number, then for the page. If ping to a number works and the name does not, the problem is DNS.' },
      { think: 'PC3 lives in another network. Who carries the packet across, and who carries it back?', nudge: 'The router needs one address in each network. Both computers need their gateway.', steps: ['Add a router and a PC. Cable the router to Switch1 and to PC3.', 'Router: Gig0/0 is 192.168.1.1, Gig0/1 is 192.168.2.1.', 'PC1: gateway 192.168.1.1.', 'PC3: address 192.168.2.10, gateway 192.168.2.1.'], run: ['ping 192.168.2.10'], look: 'The packet passed through the router in both directions. You just built the smallest possible internet.' },
    ],
  },
  'build-a-dmz': {
    idea: 'A public web server will be attacked, so it does not belong next to your database. You give it a room of its own, and doors that open in one direction only.',
    flow: [['globe', 'Internet', 'everybody'], ['server', 'DMZ', 'only the web server'], ['shield', 'Firewall', 'reads from the top'], ['data', 'Inside', 'the database']],
    words: [['DMZ', 'A zone between the internet and your own network, for public servers.'], ['First match', 'The firewall uses the first rule that fits and ignores the rest.'], ['Attack path', 'The way from the internet to something valuable, step by step.']],
    trap: 'Adding a DENY at the bottom. An ALLOW further up was already used, so your rule is never read.',
    tasks: [
      { think: 'Which machine does the whole world talk to? Where does it stand now?', nudge: 'List the zones and move web-01.', run: ['zone list', 'zone set web-01 dmz'], look: 'If somebody breaks into web-01 now, they are not automatically inside your office network.' },
      { think: 'Ask the firewall: may the web server reach the database? Which rule says so?', nudge: 'Test it first. The answer names the rule that is too friendly. There is a second one below it.', run: ['fw list', 'fw test web-01 db-01 22', 'fw set 2 deny', 'fw set 3 deny'], look: 'Rule 4 already said DENY, but rules 2 and 3 were read first. The order is part of the rule.' },
      { think: 'Do the rules do what you meant? How can you be sure?', nudge: 'Let the lab send a customer and two attackers.', run: ['fw simulate'], look: 'The customer gets in and both attackers are stopped. A test needs both, because a firewall that blocks everybody passes every attack test.' },
    ],
  },
  'live-firewall': {
    idea: 'Traffic is running while you work. Every rule you write takes effect at once, and you see customers and attackers come through or stop.',
    flow: [['globe', 'Traffic', 'good and bad mixed'], ['eye', 'Log', 'who wants what?'], ['shield', 'Rules', 'the first match decides'], ['clock', 'Hold', 'ten seconds, all right']],
    words: [['ufw', 'The simple firewall of Ubuntu Linux.'], ['Default policy', 'What happens when no rule fits.'], ['Flood', 'So many fake requests that real visitors do not get through.']],
    trap: 'Switching the default to deny before the shop has its own rule. For that moment every customer stands outside.',
    tasks: [
      { think: 'One person may use port 22, all others not. Which rule has to be on top?', nudge: 'First allow the admin’s address. Then deny the port for everybody.', steps: ['Rule 1, “Put it at the top”: allow from 10.0.9.5 to 10.0.1.10, port 22.', 'Rule 2, below it: deny port 22 for everybody.'], run: ['ufw insert 1 allow from 10.0.9.5 to 10.0.1.10 port 22', 'ufw deny 22', 'ufw status numbered'], look: 'The admin matches rule 1 and gets in. Everybody else falls to rule 2.' },
      { think: 'The flood uses port 443, and so do your customers. What can you block instead?', nudge: 'Block who it is, and not where it goes. The live log shows the address.', steps: ['Find “Flood of fake requests” in the live log and press Block.'], run: ['ufw insert 1 deny from 192.0.2.50'], look: 'Only one address is out. A real flood comes from thousands, and then your internet provider has to help.' },
      { think: 'Instead of forbidding every bad thing: can you list the few good ones?', nudge: 'Who needs what? Customers need the shop. The shop needs its database. Then close the rest.', steps: ['Allow port 443 for everybody.', 'Allow 10.0.1.10 to 10.0.2.20, port 5432.', 'Set the default policy to deny and wait ten seconds.'], run: ['ufw allow 443', 'ufw allow from 10.0.1.10 to 10.0.2.20 port 5432', 'ufw default deny', 'test'], look: 'An infected office PC was stopped as well, and you never wrote a rule for it. That is the strength of deny by default.' },
    ],
  },
  'subnetting-lab': {
    idea: 'Subnetting means cutting one big network into equal pieces. If you know the size of a piece, you can work out everything else in your head.',
    flow: [['hash', 'The /26', '6 bits are left'], ['network', 'Block size', '2 to the 6 is 64'], ['cable', 'Blocks', '0, 64, 128, 192'], ['flag', 'Answer', 'which block is it in?']],
    words: [['Prefix (/26)', 'How many of the 32 bits belong to the network.'], ['Network address', 'The first address of a block. No device may use it.'], ['Broadcast address', 'The last address of a block. It means “everybody here”.']],
    trap: 'Counting the first and last address as usable. Always take away two.',
    tasks: [
      { think: 'A /26 has blocks of 64 addresses. In which block is number 77?', nudge: 'The blocks start at 0, 64, 128 and 192. Take the last start that is not bigger than 77.', run: ['ipcalc 192.168.10.77/26', 'answer q1 192.168.10.64'], look: '77 is between 64 and 127, so the block starts at 64.' },
      { think: 'Where does the next block start? What comes just before it?', nudge: 'The next one starts at 128.', run: ['answer q2 192.168.10.127'], look: '128 minus 1 is 127. The usable addresses are the ones in between: 65 to 126.' },
      { think: 'You need four equal parts. How many bits is that, and which part has number 130?', nudge: 'Four parts need two bits: 24 plus 2 is 26. Then do the same as in task 1.', run: ['subnet split 10.0.0.0/24 4', 'answer q3 10.0.0.128/26'], look: '130 lies between 128 and 191, so it is the third part.' },
    ],
  },
  'cloud-security-basics': {
    idea: 'In the cloud, one wrong setting is enough to publish a company’s data. You find three of the most common ones and close them.',
    flow: [['user', 'Role', 'may do too much'], ['data', 'Bucket', 'open for the world'], ['server', 'SSH', 'open for the world'], ['cloud', 'Closed', 'only what is needed']],
    words: [['IAM role', 'A set of rights a person or program can use.'], ['Bucket', 'A storage place for files in the cloud (S3).'], ['Security group', 'The firewall of a cloud server.']],
    trap: 'Writing * because it works at once. It does, for the attacker too.',
    tasks: [
      { think: 'A program that only reads reports: what does it need, and what does it have?', nudge: 'One action is enough, on one folder. Everything with a star has to go.', run: ['aws iam get-role-policy --role-name reporting-role', 'aws iam put-role-policy --role-name reporting-role --action s3:GetObject --resource "arn:aws:s3:::acme-reports/reports/*"'], look: 'Before, a leaked key could delete every bucket. Now it can read reports, and nothing else.' },
      { think: 'Who can read the reports bucket right now, without a password?', nudge: 'There are two switches: a general block for public access, and the list of who may read.', run: ['aws s3api put-public-access-block --bucket acme-reports', 'aws s3api put-bucket-acl --bucket acme-reports --acl private'], look: 'The block also protects you from the next person who makes the bucket public by mistake.' },
      { think: 'Port 22 is open for 0.0.0.0/0. Who is that?', nudge: 'It means every address in the world. Remove the rule or allow only your VPN.', run: ['aws ec2 revoke-security-group-ingress --group-id sg-web --protocol tcp --port 22 --cidr 0.0.0.0/0'], look: 'The website stays public on 443. The way in for administrators is not public any more.' },
    ],
  },
  'malware-triage': {
    idea: 'Is this file dangerous? You answer in three steps and never start it on your own computer: known fingerprint, suspicious text, behaviour in a cage.',
    flow: [['file', 'File', 'invoice.exe'], ['hash', 'Fingerprint', 'known already?'], ['search', 'Texts', 'what does it contain?'], ['eye', 'Sandbox', 'what does it do?']],
    words: [['Sandbox', 'A closed computer where a program may run and is watched.'], ['Persistence', 'How malware makes sure it starts again after a reboot.'], ['Beacon', 'A regular “I am here” to the attacker’s server.']],
    trap: 'Uploading a customer’s file to a public service. Look up only the fingerprint. The file itself may be secret.',
    tasks: [
      { think: 'How do you ask “does anybody know this file?” without sending the file?', nudge: 'Calculate its SHA-256 and look that up.', run: ['sha256sum invoice.exe', `vt lookup ${SAMPLE_HASH}`], look: '47 of 72 scanners know it. Zero hits would not mean it is safe, only that it is new.' },
      { think: 'Which of these texts would a normal invoice program not need?', nudge: 'Three of them: an address on the internet, a place where programs start by themselves, and functions that reach into other programs.', run: ['strings invoice.exe', 'ioc add 3', 'ioc add 5', 'ioc add 7'], look: 'A date function and an error text are in every program. The three you marked are not.' },
      { think: 'Which summary contains only things you really saw?', nudge: 'Go through each half sentence and look for its line in the sandbox report.', run: ['sandbox run invoice.exe', 'summary 2'], look: 'Run key, injection, connection every 6 seconds: each claim has its line. No file was encrypted, so it is not ransomware.' },
    ],
  },
  'phishing-analysis': {
    idea: 'A mail says your mailbox closes today. You find out who really sent it, prove it, and protect the colleagues who got it too.',
    flow: [['mail', 'Mail', 'hurry, or else'], ['globe', 'Link', 'who owns it?'], ['file', 'Headers', 'what the server saw'], ['shield', 'Response', 'help everybody']],
    words: [['Domain', 'The registered name of a website: the last two parts before the first slash.'], ['SPF', 'A public list: these servers may send mail for us.'], ['DKIM', 'A signature that shows the mail was not changed.']],
    trap: 'Looking for spelling mistakes. Good phishing has none. The address does not lie.',
    tasks: [
      { think: 'The address contains novatech.example. Does it belong to NovaTech?', nudge: 'Find the first single slash. Then read to the left: the last two parts count.', steps: ['Click the link in the mail to inspect it, without opening it.', 'Choose account-check.example as the real owner.'], look: 'Everything on the left can be chosen freely. Only the last two parts have to be bought.' },
      { think: 'From says NovaTech. Which lines say something else?', nudge: 'Three lines: where errors are sent, and two that contain the word fail.', steps: ['Open the Headers tab.', 'Flag Return-Path, Received-SPF and Authentication-Results.'], look: 'From is typed by the sender. The other three were written or checked by mail servers.' },
      { think: 'If you got this mail, who else did? What do they need?', nudge: 'Three actions: tell the team, clean up everywhere, help those who typed their password.', steps: ['Open the Response tab.', 'Choose: report it, block the domain and remove the mail everywhere, reset the passwords of those who typed them in.'], look: 'Nobody is blamed. People who feel safe report the next mail in a minute.' },
    ],
  },
  'cryptography-basics': {
    idea: 'Three small experiments show what cryptography can do: notice a change, hide a message, and keep passwords safe even when they are stolen.',
    flow: [['hash', 'Hash', 'shows every change'], ['key', 'Cipher', 'hides a message'], ['search', 'Brute force', 'tries every key'], ['lock', 'Salt', 'makes each one different']],
    words: [['Hash', 'A fingerprint. You cannot go back from it to the text.'], ['Cipher', 'Hides a text. With the key you can go back.'], ['Brute force', 'Trying every possible key.']],
    trap: 'Saying a password is “encrypted” when it is hashed. What is encrypted can be decrypted again. A hash cannot.',
    tasks: [
      { think: 'If you change one digit in a message, how much of the fingerprint changes?', nudge: 'Change exactly one character and compare the two values.', steps: ['Open Hashing.', 'Change 100 to 900 and look at the coloured bits.'], look: 'About half of all bits change. Nobody can change a file a little and keep the fingerprint.' },
      { think: 'There are only 25 keys. How long would a computer need?', nudge: 'Turn the key until the first word is THE.', steps: ['Open Cipher.', 'Turn the key to 7.'], look: 'You needed a minute, a computer needs no time at all. A modern 256-bit key has more possibilities than there are atoms on Earth.' },
      { think: 'Two people have the same hash. What does that tell a thief?', nudge: 'Find the two equal values. Then add something different to each password.', steps: ['Open Passwords and mark the two people with equal values: bea and dana.', 'Turn on the salt.'], look: 'With a salt the same password looks different for every person. The thief has to attack each one separately.' },
    ],
  },
  'secure-coding': {
    idea: 'Three small bugs, each only one line long, each famous. You find the line, choose the fix and see the attack fail.',
    flow: [['code', 'Read', 'where does text come in?'], ['bug', 'Find', 'one line is wrong'], ['wrench', 'Fix', 'remove the cause'], ['shield', 'Test', 'the attack fails']],
    words: [['Parameter', 'A place in a command where only data can go.'], ['innerHTML', 'Puts text on a page and runs what is in it.'], ['Ownership check', 'Does this record belong to the person who asks?']],
    trap: 'Checking only in the browser. A visitor can change everything that runs on their side.',
    tasks: [
      { think: 'In which line does the visitor’s text become part of a command?', nudge: 'Look for the plus signs that glue text together.', steps: ['Open Login and click line 3.', 'Choose the fix with $1 and values.'], look: 'The database receives the command and the email separately.' },
      { think: 'Which line lets the browser read a comment as part of the page?', nudge: 'innerHTML has a sister that only knows text.', steps: ['Open Comments and click line 4.', 'Choose textContent.'], look: 'The attack is now shown as letters, and nothing runs.' },
      { think: 'The visitor is logged in. Is the invoice theirs?', nudge: 'Search only among the invoices of this user.', steps: ['Open Invoices and click line 2.', 'Choose the fix with ownerId.'], look: 'A stranger’s invoice is simply not found. The server does not even say that it exists.' },
    ],
  },
}
