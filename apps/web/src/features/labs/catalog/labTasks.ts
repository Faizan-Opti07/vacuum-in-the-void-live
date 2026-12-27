/**
 * Hands-on tasks for every lab room.
 *
 * Both the visual workspace and the terminal call `emit(event)` when the learner
 * does something meaningful. A task completes when its `event` string is emitted,
 * so learners can solve each task either way.
 */
export interface LabTask {
  title: string
  instruction: string
  /** Hint for the visual workspace (or the terminal, for terminal-only labs). */
  hint: string
  /** Hint for solving the task in the terminal tab. */
  shell?: string
  /** Shown after completion: why this skill matters on the job. */
  why: string
  event: string
}

export const labTasks: Record<string, [LabTask, LabTask, LabTask]> = {
  'linux-fundamentals': [
    { title: 'Move around the filesystem', instruction: 'Use ls to look around your home directory, then change into the projects directory with cd.', hint: 'Run: cd projects', why: 'Every incident, server fix and CTF starts with finding your way around a Linux box quickly.', event: 'cwd:/home/student/projects' },
    { title: 'Protect your notes', instruction: 'notes.txt is readable by every user. Remove group and other permissions so only you can read and write it.', hint: 'Owner read+write is 6, nothing for group/other is 0. Try: chmod 600 notes.txt', why: 'World-readable files are one of the most common ways secrets such as keys and passwords leak on shared servers.', event: 'chmod:/home/student/notes.txt:600' },
    { title: 'Hunt down the flag', instruction: 'A flag file is hidden somewhere under your home directory. Find it, then read it with cat.', hint: 'find /home/student -name flag.txt shows the full path. Hidden directories start with a dot.', why: 'Attackers hide tools in dot-directories. find is how defenders locate them during an investigation.', event: 'read:/home/student/projects/.recon/flag.txt' },
  ],
  'linux-mastery': [
    { title: 'Bring nginx back', instruction: 'The web service is down after a reboot. Check its status, start it, and make sure it starts automatically at boot.', hint: 'systemctl status nginx, then systemctl start nginx and systemctl enable nginx', why: 'A service that is started but not enabled silently disappears after the next reboot, a classic production outage.', event: 'service:up:nginx' },
    { title: 'Find the full disk', instruction: 'nginx keeps failing because a filesystem is out of space. Report disk usage in human-readable form.', hint: 'df -h shows usage per mount point.', why: 'A full /var stops logging. Attackers sometimes fill disks on purpose so their activity is never recorded.', event: 'cmd:df' },
    { title: 'Automate the cleanup', instruction: 'Inspect scripts/cleanup.sh and run it to rotate the oversized logs.', hint: 'cat scripts/cleanup.sh, then bash scripts/cleanup.sh', why: 'Always read a script before running it. Automation turns a 2 a.m. manual fix into a repeatable job.', event: 'script:cleanup' },
  ],
  'linux-privilege-escalation': [
    { title: 'Check sudo policy', instruction: 'List the commands your account may run through sudo.', hint: 'sudo -l', why: 'Overly broad sudo rules are the fastest path from a normal user to root, so auditors check them first.', event: 'run:sudo -l' },
    { title: 'Audit SUID binaries', instruction: 'Search the whole filesystem for files with the SUID bit set.', hint: 'find / -perm -4000 2>/dev/null', why: 'An unexpected SUID binary such as find or vim lets any user run commands as root.', event: 'find:suid' },
    { title: 'Review scheduled jobs', instruction: 'Read the system-wide crontab and look for a job that runs a writable script as root.', hint: 'cat /etc/crontab', why: 'A world-writable script executed by root cron is a privilege escalation waiting to happen.', event: 'read:/etc/crontab' },
  ],
  'active-directory-basics': [
    { title: 'Enumerate domain users', instruction: 'List the user accounts that exist in the CORP domain.', hint: 'net user /domain', why: 'Knowing which accounts exist, especially service accounts, is the first step for both attackers and defenders.', event: 'run:net user /domain' },
    { title: 'Inspect Kerberos tickets', instruction: 'Show the Kerberos tickets cached for your logon session.', hint: 'klist', why: 'Stolen Kerberos tickets enable pass-the-ticket attacks. Seeing them helps you understand what an attacker could reuse.', event: 'run:klist' },
    { title: 'Review account policy', instruction: 'Check the domain password and lockout policy that defends against password spraying.', hint: 'net accounts /domain', why: 'Lockout thresholds and minimum length decide how long password spraying takes against the whole company.', event: 'run:net accounts /domain' },
  ],
  'pentest-foundations': [
    { title: 'Agree the rules of engagement', instruction: 'Read the engagement scope and confirm every rule before sending traffic.', hint: 'Tick all three rules in the Scope tab and sign.', shell: 'cat scope.txt, then roe sign', why: 'Testing without written permission is a crime. The RoE is what separates a penetration tester from an attacker.', event: 'roe:signed' },
    { title: 'Enumerate safely', instruction: 'Request /robots.txt on the in-scope host to discover paths the developers tried to hide.', hint: 'Set the path to /robots.txt and press Send.', shell: 'curl -i http://training.local/robots.txt  (or gobuster dir -u http://training.local -w wordlist.txt)', why: 'robots.txt tells search engines what not to index, and often points testers straight to sensitive areas.', event: 'path:/robots.txt' },
    { title: 'Write a finding', instruction: 'Probe the hidden path you found, then file a finding with the correct class and remediation.', hint: 'GET /admin returns 403, but try the role cookie. Report it as Broken access control.', shell: 'curl -b "role=admin" http://training.local/admin, then report access --fix authz', why: 'A finding is only useful with evidence and a root-cause fix. That is what the client actually pays for.', event: 'report:access' },
  ],
  'web-pentest': [
    { title: 'Map the admin boundary', instruction: 'Send a request to /admin and observe how the server refuses you.', hint: 'Method GET, path /admin.', shell: 'curl -i http://training.local/admin', why: 'Status codes such as 401, 403 and 404 reveal how an application enforces access, which tells you where to probe next.', event: 'status:403' },
    { title: 'Break object-level authorization', instruction: 'Your profile is user 7. Request another user’s record through the API.', hint: 'GET /api/users/1', shell: 'cat session.txt, then curl -b "session=student-7" http://training.local/api/users/1', why: 'IDOR is the top API vulnerability: changing one number in a URL exposes other customers’ data.', event: 'vuln:idor' },
    { title: 'Report the IDOR', instruction: 'File the finding with the matching class and the fix that actually solves it.', hint: 'Class: Insecure direct object reference. Fix: check ownership server-side.', shell: 'report idor --fix ownership', why: 'Hiding IDs or adding a WAF rule does not fix IDOR. Only a server-side ownership check does.', event: 'report:idor' },
  ],
  'owasp-top-ten': [
    { title: 'Trigger an injection error', instruction: 'The search endpoint concatenates input into SQL. Send a quote-based payload to /search.', hint: "Path: /search?q=' OR '1'='1", shell: `curl "http://training.local/search?q=' OR '1'='1"`, why: 'A single quote that breaks the query proves user input is being executed as SQL.', event: 'vuln:sqli' },
    { title: 'Find reflected XSS', instruction: 'Check whether the same parameter reflects HTML back without encoding.', hint: 'Path: /search?q=<script>alert(1)</script>', shell: 'curl "http://training.local/search?q=<script>alert(1)</script>"', why: 'Reflected XSS lets an attacker run JavaScript in a victim’s browser through a crafted link.', event: 'vuln:xss' },
    { title: 'Recommend the fix', instruction: 'File the SQL injection finding with the correct secure-coding remediation.', hint: 'Class: SQL injection. Fix: parameterized queries.', shell: 'report sqli --fix params', why: 'Parameterized queries remove the whole class of bug. Filtering bad characters only hides it.', event: 'report:sqli' },
  ],
  'network-enumeration': [
    { title: 'Discover live hosts', instruction: 'Run a ping sweep against the in-scope range 10.10.24.0/24.', hint: 'Keep the default target and press Host discovery.', shell: 'nmap -sn 10.10.24.0/24', why: 'You cannot defend or test what you have not found. Asset discovery always comes first.', event: 'scan:discovery' },
    { title: 'Read a service banner', instruction: 'Run a service scan on a discovered host and open one of its banners.', hint: 'Select 10.10.24.18, press Service scan, then click a port.', shell: 'nmap -sV 10.10.24.18  or  nc -nv 10.10.24.18 21', why: 'Banners reveal exact software versions, which you can match against known vulnerabilities.', event: 'banner:any' },
    { title: 'Record the finding', instruction: 'Add the outdated service you identified to the findings log.', hint: 'Open the vsftpd 2.3.4 banner and press Add to findings.', shell: 'searchsploit vsftpd 2.3.4, then finding add "vsftpd 2.3.4 on 10.10.24.18:21"', why: 'Unrecorded findings are lost findings. Clear notes make the final report possible.', event: 'finding:vsftpd' },
  ],
  'lan-builder': [
    { title: 'Make two PCs talk', instruction: 'Connect PC1 and PC2 to the switch with cables. Give both an address in the same network, then ping one from the other.', hint: 'Choose Cable, click PC1, then Switch1. Do the same for PC2. Set PC1 to 192.168.1.10 and PC2 to 192.168.1.11, both with mask 255.255.255.0. Then type in PC1: ping 192.168.1.11', why: 'This is every office network in small: a switch, some computers, and one address range they share.', event: 'lan:ping' },
    { title: 'Open a website by name', instruction: 'Add a server to the switch and give it an address. Turn on its web and DNS services and add a DNS record for intranet.local. Then open that name from a PC.', hint: 'Server1: 192.168.1.20, web on, DNS on, record intranet.local to 192.168.1.20. On PC1 set the DNS server to 192.168.1.20, then type: curl http://intranet.local', why: 'When “the internet is down”, very often only DNS is down. Now you know how to tell the difference.', event: 'lan:web' },
    { title: 'Reach a second network', instruction: 'Add a router and a PC in the network 192.168.2.0. Give the router one address in each network, set the default gateways, and ping across.', hint: 'Connect the router to Switch1 and to the new PC3. Router: Gig0/0 192.168.1.1 and Gig0/1 192.168.2.1. PC1 gateway 192.168.1.1. PC3: 192.168.2.10, gateway 192.168.2.1. Then in PC1: ping 192.168.2.10', why: 'The reply needs a route too. A missing gateway on the other side is one of the most common reasons a ping fails.', event: 'lan:routed' },
  ],
  'live-firewall': [
    { title: 'Keep strangers out of SSH', instruction: 'Somebody is guessing passwords on port 22 of the shop server. Only the admin PC, 10.0.9.5, may log in there. Customers must still reach the shop.', hint: 'Order matters. First, at the top: allow from 10.0.9.5 to 10.0.1.10 port 22. Below it: deny port 22 for everybody. In the terminal: ufw insert 1 allow from 10.0.9.5 to 10.0.1.10 port 22, then ufw deny 22', why: 'Open SSH is found within minutes and tried all day. Allowing it for known addresses only ends that.', event: 'wall:ssh' },
    { title: 'Stop the flood, keep the customers', instruction: 'One address sends endless fake requests to the shop. Block that sender, but keep port 443 open for customers.', hint: 'Find the flood in the live log and press Block, or type: ufw insert 1 deny from 192.0.2.50', why: 'Blocking the port would stop the attack and the business. Block as little as you can. Big floods come from thousands of addresses, and then you need your provider.', event: 'wall:flood' },
    { title: 'Close the rest and hold', instruction: 'Change the default to deny, then allow only what people need. Keep everything right for ten seconds of live traffic.', hint: 'Set the default policy to deny. Then allow port 443 for everybody, and 10.0.1.10 to 10.0.2.20 on port 5432. In the terminal: ufw default deny, ufw allow 443, ufw allow from 10.0.1.10 to 10.0.2.20 port 5432, then test', why: 'With "deny" as the default you do not have to know every attack. The infected PC was stopped without a rule of its own.', event: 'wall:held' },
  ],
  'metasploitable-2': [
    { title: 'Read the rules, then scan', instruction: 'You may test one machine: 10.10.24.66. Read the rules of engagement, then find its open ports and the version of each service.', hint: 'Press Read the rules, then Scan the target. In the terminal: cat scope.txt, then nmap -sV 10.10.24.66', why: 'Versions tell you which weaknesses are possible. The written rules are what makes this a test and not a crime.', event: 'target:scan' },
    { title: 'Prove one weakness', instruction: 'Open one session through a weakness you found, read /root/proof.txt, and leave without changing anything.', hint: 'In the terminal: msfconsole, search vsftpd, use 0, set RHOSTS 10.10.24.66, check, run. Then: id, cat /root/proof.txt, exit', why: 'One clear proof convinces the owner. More would only add risk for them.', event: 'target:proof' },
    { title: 'Repair it and test again', instruction: 'Five services give away the whole machine. Find them, choose the fix that really works for each, and scan again.', hint: 'Look at ports 21, 445, 1524, 3632 and 6667, and choose a fix for each. Then press Scan again. In the terminal: fix 21, then fix 21 b', why: 'A weakness counts as fixed only after a second test. This half of the work is what the client pays for.', event: 'target:hardened' },
  ],
  'build-a-dmz': [
    { title: 'Move the web server to the DMZ', instruction: 'The public web server sits in the internal LAN. Place it in the DMZ zone.', hint: 'Use the zone selector on the web-01 card.', shell: 'zone list, then zone set web-01 dmz', why: 'Public-facing servers get attacked first. A DMZ keeps a compromise away from internal systems.', event: 'zone:web:dmz' },
    { title: 'Fix the firewall rules', instruction: 'Rules are first-match. Change the rules that let the Internet or the web server reach the database.', hint: 'Set rule 2 and rule 3 to DENY.', shell: 'fw list, fw test web-01 db-01 22, then fw set 2 deny and fw set 3 deny', why: 'One over-broad ALLOW rule above a DENY rule silently defeats the whole policy.', event: 'fw:db-blocked' },
    { title: 'Prove it with an attack simulation', instruction: 'Run the simulation. HTTPS must reach the web server, every path to the database must be blocked.', hint: 'Press Simulate traffic after fixing zones and rules.', shell: 'fw simulate', why: 'Testing your rules against real attack paths is how you know segmentation actually works.', event: 'fw:sim-pass' },
  ],
  'subnetting-lab': [
    { title: 'Network address', instruction: 'What is the network address of 192.168.10.77/26?', hint: 'A /26 has blocks of 64: .0, .64, .128, .192.', shell: 'ipcalc 192.168.10.77/26, then answer q1 <network>', why: 'Firewall rules, ACLs and scan scopes are written in subnets. Getting them wrong exposes or blocks the wrong hosts.', event: 'subnet:q1' },
    { title: 'Broadcast address', instruction: 'What is the broadcast address of the same /26 subnet?', hint: 'It is the last address before the next block starts at .128.', shell: 'answer q2 <broadcast>', why: 'The broadcast address cannot be assigned to a host, so knowing it prevents addressing mistakes.', event: 'subnet:q2' },
    { title: 'Route a host', instruction: 'Split 10.0.0.0/24 into four equal subnets. Which subnet (in CIDR) contains 10.0.0.130?', hint: 'Four subnets need 2 extra bits, so /26. Blocks: .0, .64, .128, .192.', shell: 'subnet split 10.0.0.0/24 4, then answer q3 <subnet/26>', why: 'Splitting networks is how you separate servers, users and guests into zones you can control.', event: 'subnet:q3' },
  ],
  'soc-fundamentals': [
    { title: 'Triage by severity', instruction: 'Filter the queue to CRITICAL alerts so the most urgent work comes first.', hint: 'Use the severity filter above the event table.', shell: 'logs --severity CRITICAL', why: 'SOCs receive thousands of alerts a day. Triage decides which one gets attention first.', event: 'filter:severity:CRITICAL' },
    { title: 'Decide the verdict', instruction: 'Inspect the critical db-01 alert and classify it.', hint: 'A 4.2 GB transfer to an unknown IP at 02:14 is a true positive.', shell: 'show e6, then verdict e6 tp', why: 'Analysts are measured on accurate verdicts. False negatives miss breaches, false positives waste the team’s time.', event: 'verdict:true-positive' },
    { title: 'Build the timeline', instruction: 'Pin at least three events that tell the story of the intrusion to the case.', hint: 'Pin the scan, the web shell and the exfil events.', shell: 'pin e1, pin e3, pin e6, then timeline', why: 'A timeline turns scattered alerts into a story that managers, lawyers and responders can act on.', event: 'pin:3' },
  ],
  'siem-log-analysis': [
    { title: 'Search for the service account', instruction: 'Search the logs for backup_svc to see where it was used.', hint: 'Type backup_svc into the search field.', shell: 'grep -i backup_svc events.log', why: 'Service accounts often have broad access and weak monitoring, which makes them attackers’ favourite.', event: 'search:backup_svc' },
    { title: 'Pivot to the web server', instruction: 'Filter events to host web-01 to correlate the intrusion path.', hint: 'Use the host filter.', shell: 'logs --host web-01', why: 'Pivoting from one indicator to the host, user or IP behind it is the core SIEM skill.', event: 'filter:host:web-01' },
    { title: 'Pin decisive evidence', instruction: 'Pin three events that prove the attack chain.', hint: 'Path traversal → shell → SSH login.', shell: 'pin e2, pin e3, pin e4', why: 'Decisive evidence links each step of the attack, so nobody can dismiss it as coincidence.', event: 'pin:3' },
  ],
  'threat-hunting': [
    { title: 'State a hypothesis', instruction: 'Pick the hunting hypothesis that the telemetry can actually prove or disprove.', hint: 'It must name a behaviour you can observe in process logs.', shell: 'hypothesis, then hypothesis choose 2', why: 'Hunts without a testable hypothesis turn into endless log browsing.', event: 'hypothesis:set' },
    { title: 'Hunt encoded PowerShell', instruction: 'Search process telemetry for powershell to test the hypothesis.', hint: 'Type powershell into the search field.', shell: 'grep -i powershell events.log', why: 'Encoded PowerShell launched by Office is one of the most common initial-access techniques (MITRE T1059.001).', event: 'search:powershell' },
    { title: 'Promote to detection', instruction: 'Inspect the suspicious process event and turn it into a detection rule.', hint: 'Open the -enc event and press Create detection.', shell: 'show e5, then detect create e5', why: 'Every successful hunt should become an automated detection, so the next attack is caught without a human.', event: 'detection:created' },
  ],
  'incident-response': [
    { title: 'Scope with a timeline', instruction: 'Pin three events that define the start, spread and impact of the breach.', hint: 'Scan → web shell → exfil.', shell: 'pin e1, pin e3, pin e6', why: 'Containing before scoping often misses the attacker’s other footholds.', event: 'pin:3' },
    { title: 'Contain the database', instruction: 'Choose the containment action that stops exfiltration with the least business impact.', hint: 'Isolate db-01 from the network.', shell: 'contain isolate db-01', why: 'Isolation stops the damage while keeping memory evidence that a power-off would destroy.', event: 'contain:isolate-db-01' },
    { title: 'Cut the attacker’s access', instruction: 'Remove the credential the attacker used to move laterally.', hint: 'Disable backup_svc.', shell: 'contain disable-account backup_svc', why: 'If the stolen credential still works, the attacker simply walks back in after cleanup.', event: 'contain:disable-backup_svc' },
  ],
  'digital-forensics-fundamentals': [
    { title: 'Verify the evidence image', instruction: 'Hash disk-image.E01 and confirm it matches the acquisition hash.', hint: 'Open disk-image.E01 and press Verify SHA-256.', shell: 'cat acquisition.txt, then sha256sum disk-image.E01', why: 'Matching hashes prove the evidence was not altered, which keeps it admissible in court.', event: 'verify:disk' },
    { title: 'Spot the timestamp anomaly', instruction: 'Open timeline.csv and flag the file that was modified after the image was acquired.', hint: 'Acquisition was at 03:10 UTC. Look for a later modified time.', shell: 'cat timeline.csv | grep Modified, then flag tl-4', why: 'Changes after acquisition mean the live system was touched, and the report must explain them.', event: 'flag:tl-4' },
    { title: 'Observation vs conclusion', instruction: 'In case-notes.txt classify each statement as an observation or a conclusion.', hint: 'Observations are directly visible in the evidence; conclusions are inferred.', shell: 'cat case-notes.txt, then classify s1 observation (repeat for s2-s4)', why: 'Mixing facts with opinions is the fastest way to have a forensic report torn apart in court.', event: 'classify:done' },
  ],
  'memory-forensics': [
    { title: 'Odd parent, odd child', instruction: 'In the pstree view, flag the process with a suspicious parent.', hint: 'Word should not spawn PowerShell.', shell: 'vol -f memory.raw windows.pstree, then flag proc-4120', why: 'Abnormal parent-child pairs reveal malware even when the file on disk has been deleted.', event: 'flag:proc-4120' },
    { title: 'Recover the C2 connection', instruction: 'Open netscan and flag the connection owned by the suspicious process.', hint: 'Match the PID 4120.', shell: 'vol -f memory.raw windows.netscan, then flag conn-3', why: 'Live connections in RAM reveal the attacker’s command server, which you can then block everywhere.', event: 'flag:conn-3' },
    { title: 'Find injected code', instruction: 'Run malfind and flag the memory region with an executable, writable page and an MZ header.', hint: 'PAGE_EXECUTE_READWRITE plus MZ is a classic injection sign.', shell: 'vol -f memory.raw windows.malfind, then flag mal-2', why: 'Fileless malware lives only in memory. malfind is how investigators prove it existed.', event: 'flag:mal-2' },
  ],
  'network-forensics': [
    { title: 'Follow the conversation', instruction: 'Open capture.pcap and follow the HTTP stream between the victim and the external host.', hint: 'Click the stream to 198.51.100.77.', shell: 'tshark -r capture.pcap -q -z conv,ip, then tshark -r capture.pcap -q -z follow,tcp,ascii,1', why: 'Reassembling a conversation shows exactly what was sent, not just that traffic happened.', event: 'follow:stream-2' },
    { title: 'Extract the indicator', instruction: 'Flag the suspicious DNS lookup as an indicator of compromise.', hint: 'Look for a random-looking subdomain.', shell: 'tshark -r capture.pcap -Y dns, then flag dns-3', why: 'Malicious domains become IOCs you can block and search for across the whole company.', event: 'flag:dns-3' },
    { title: 'Reconstruct the exfil', instruction: 'Flag the packet that carries data out of the network.', hint: 'Large POST to the external host.', shell: 'tshark -r capture.pcap -Y http.request, then flag http-post', why: 'Proving what data left, and how much, decides breach notification and legal obligations.', event: 'flag:http-post' },
  ],
  'cloud-security-basics': [
    { title: 'Apply least privilege', instruction: 'The reporting role can do anything to any bucket. Narrow it to read-only on the reports prefix.', hint: 'Keep only s3:GetObject and scope the resource.', shell: 'aws iam get-role-policy --role-name reporting-role, then aws iam put-role-policy --role-name reporting-role --action s3:GetObject --resource "arn:aws:s3:::acme-reports/reports/*"', why: 'Over-permissive IAM roles turn one leaked key into a full account takeover.', event: 'fix:iam' },
    { title: 'Close the public bucket', instruction: 'The reports bucket is world-readable. Block public access.', hint: 'Turn on Block public access and set ACL to private.', shell: 'aws s3api put-public-access-block --bucket acme-reports, then aws s3api put-bucket-acl --bucket acme-reports --acl private', why: 'Public S3 buckets are behind many of the largest data leaks ever reported.', event: 'fix:bucket' },
    { title: 'Restrict SSH', instruction: 'Remove SSH exposure to 0.0.0.0/0 from the security group.', hint: 'Change the source to the VPN range 10.8.0.0/16 or delete the rule.', shell: 'aws ec2 revoke-security-group-ingress --group-id sg-web --protocol tcp --port 22 --cidr 0.0.0.0/0', why: 'Internet-wide scanners find open SSH within minutes and start brute-forcing immediately.', event: 'fix:sg' },
  ],
  'malware-triage': [
    { title: 'Hash and look up the sample', instruction: 'Compute the SHA-256 of invoice.exe and look it up in threat intel.', hint: 'Metadata tab → Compute hash → Lookup.', shell: 'sha256sum invoice.exe, then vt lookup <hash>', why: 'A hash lookup can identify known malware in seconds, before anyone runs it.', event: 'hash:lookup' },
    { title: 'Mark suspicious strings', instruction: 'Mark the three strings that indicate network or persistence behavior.', hint: 'URLs, Run keys and process injection APIs are suspicious.', shell: 'strings invoice.exe, then ioc add <n> for the URL, the Run key and the injection APIs', why: 'Strings give quick IOCs such as C2 URLs and registry keys without executing the sample.', event: 'strings:3' },
    { title: 'Summarize behavior', instruction: 'Detonate the sample in the sandbox and pick the accurate behavior summary.', hint: 'Read the process and network events before choosing.', shell: 'sandbox run invoice.exe, then summary <n>', why: 'Responders act on your summary, so every claim in it must map to observed behavior.', event: 'behavior:summary' },
  ],
  'phishing-analysis': [
    { title: 'Find who owns the link', instruction: 'Open the message and click the link to inspect it. Decide which part of the address shows the real owner.', hint: 'Read the address from the first single slash backwards. The last two parts are the registered domain.', why: 'Attackers put a trusted name at the front of the address because most people stop reading there.', event: 'phish:domain' },
    { title: 'Read the headers', instruction: 'Open the Headers tab and flag the three lines that show this mail did not come from NovaTech.', hint: 'Compare Return-Path with From, then look for the word fail.', why: 'The From line can be forged by anyone. SPF, DKIM and DMARC are how a mail server checks it.', event: 'phish:headers' },
    { title: 'Respond completely', instruction: 'Open the Response tab and choose everything the security team should do now.', hint: 'Three actions: report, clean up, and help anyone who typed a password.', why: 'One reported mail usually means many more were delivered. The response has to cover all of them.', event: 'phish:response' },
  ],
  'cryptography-basics': [
    { title: 'Flip one character', instruction: 'In Hashing, change exactly one character of the message and see how much of the hash changes.', hint: 'Change 100 to 900, for example.', why: 'A download page shows a SHA-256 value for this reason: if one bit of the file is changed, everyone can see it.', event: 'crypto:avalanche' },
    { title: 'Break the cipher', instruction: 'In Cipher, turn the key until the intercepted message becomes readable.', hint: 'There are only 25 keys. Stop when the first word is THE.', why: 'A cipher is only as strong as the number of keys. Trying them all is called brute force.', event: 'crypto:caesar' },
    { title: 'Save the passwords', instruction: 'In Passwords, find the two people with the same password, then add a salt.', hint: 'Look for two stored values that are identical.', why: 'Without a salt, one cracked hash opens every account with that password, and attackers can look hashes up in ready-made lists.', event: 'crypto:salt' },
  ],
  'secure-coding': [
    { title: 'Fix the login', instruction: 'In Login, click the vulnerable line and choose the change that stops the SQL injection.', hint: 'Look for the line that glues text together with +.', why: 'Parameterized queries remove the whole class of bug. Filters only make the attacker try a little longer.', event: 'code:sqli' },
    { title: 'Fix the comments', instruction: 'In Comments, stop a visitor’s comment from running as code.', hint: 'innerHTML reads text as HTML. What does not?', why: 'One stored script runs for every visitor and can act with their login.', event: 'code:xss' },
    { title: 'Fix the invoices', instruction: 'In Invoices, make sure a customer can only open their own invoices.', hint: 'Being logged in is not the same as being allowed. Search only in the user’s own records.', why: 'Broken access control is number one on the OWASP Top 10.', event: 'code:idor' },
  ],
}
