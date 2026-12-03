export type GuideItem={id:string;section:string;title:string;steps:string;expected:string};
export const guideItems:GuideItem[]=[
 {id:"board-type-ink",section:"WHITEBOARD",title:"Compare POS and Whiteboard grooming types",steps:"Set Ruby, Tilly and Frank N Bean to FW VIP in POS. Open their Whiteboard, then push the date again. Change one dog and reopen on a second screen. In Whiteboard settings try a custom color and the single-color option.",expected:"Each dog shows the type saved in POS. VIP FW appears in purple text at factory settings. Pet name, breed and type use the shop’s text colors. The row background retains its own pattern."},
 {id:"board-quote-history",section:"WHITEBOARD",title:"Schedule quotes and check display days",steps:"Open the Whiteboard settings. Choose the next three quotes in order from the 12 slots. Set the start date and save. Open the board on two screens at the same shop. Check Quote display history. Repeat the next day, then check another shop.",expected:"Monthly is the factory setting. Daily advances every shop day, weekly every seven days, and monthly at the change of calendar month. Both screens show the same quote in the upper left. First displayed, last displayed, and days displayed count only dates the board was viewed at this shop. A repeated opening counts once."},
 {id:"board-row-appearance",section:"WHITEBOARD",title:"Check the blank board and row colors",steps:"Open an empty date. Switch from the factory alternating rows to a single custom color. Save, reopen and repeat with the network disconnected on a prepared device.",expected:"The lined board appears immediately. Both halves use the selected row pattern. The grid stays visible when data is unavailable."},
 {id:"board-anal-billing",section:"WHITEBOARD",title:"Record an anal expression result",steps:"Book Anal Expression for Bonita only. Verify ✋ AG, select Done and acknowledge the front desk reminder. Select N/A and verify her charge is zero. On another dog without the service, select Needed and reopen the ticket. Edit the shop’s notice text, disable one notice, then disable the feature.",expected:"Done retains the booked charge. N/A removes it. Needed adds one zero-dollar line. Each enabled result appears in Ready for Pick-Up for staff, without contacting the customer or changing pickup status."},
 {id:"100-board-handoff",section:"WHITEBOARD",title:"Assign a dog once and hand off the work",steps:"Use a dog with a package and duplicate standalone prep. Select its preparer once. Select PAW in Bather. On a checked-in groom select WAG in Groomed By, then select the groomer. Refresh. Repeat with standalone services only. Under Whiteboard handoffs, rename PAW, turn WAG off and save. Reopen the board and restore the factory choices. Try each Anal Gland result, refresh and check the other dog.",expected:"The Anal Gland result stays with the selected dog on this visit. Each booked role has one dropdown per dog. With a package only package lines receive the assignment. Without a package the matching standalone lines receive it. PAW and WAG remain visible until replaced. Groomed By opens at check-in."},
 {id:"99-portal-support",section:"CUSTOMERS",title:"Guide a customer through the portal",steps:"Open Customers, choose a customer and select View customer portal. Compare their details, dogs and appointments with their signed-in portal. As a manager, reset the login and have the customer request a new code on their main mobile number.",expected:"The preview is read-only. Reset ends this customer’s portal sessions and invalidates pending codes. Another customer can continue using their own portal."},
 {id:"98-board-service",section:"WHITEBOARD",title:"Check grooming types by dog",steps:"Book a full wash and a groom for different dogs on one ticket. Open the Whiteboard. In POS Notes change one dog’s grooming type and save. Repeat for GR, FW, FFT, VIP GR, VIP FW and VIP FFT.",expected:"Each dog’s type and its configured color appear in the FW / GR / VIP cell. The other dog, arrival order and VIP eligibility keep their values."},
 {id:"97",section:"LOCAL DATABASE AND SYNC",title:"Open the shop after an overnight internet outage",steps:"On Monday, sign Zagla-M and Abby in online on the same approved PC. Wait for Ready offline for each employee. Disconnect the internet, save a change as Abby, sign out and close the app. On Tuesday morning, open Poodle Me In while still offline. Enter Abby’s PIN, save a customer, sign out, and have Zagla-M sign in and save another change. Reconnect.",expected:"Both prepared PINs work after the overnight outage. An incorrect PIN keeps the PC locked. Poodle Me In rechecks employee and device access automatically and syncs authorized changes under their original employees. If access was withdrawn while offline, the next connection disables that prepared PIN. App inactivity still locks the screen."},
 {id:"96",section:"LOCAL DATABASE AND SYNC",title:"Check the shop network during an outage",steps:"Open Settings → Network & Offline Operations on two prepared devices. Connect to the shop host, open today's Whiteboard on each and disconnect the router’s internet cable while keeping Wi-Fi on. Check in a dog and compare the arrival order. Queue a test text and email using test recipients. Reconnect and inspect each message in Communication History.",expected:"The connected devices share the check-in. Queued messages have no sent time until confirmed by the provider. Retrying the same request does not send another copy. Run the readiness test and export the support report. The report contains counts and connectivity results only."},
 {id:"95",section:"LOCAL DATABASE AND SYNC",title:"Compare a Check-in on Phone and PC",steps:"Open the same shop, location and date on two devices. Leave an unrelated saved edit awaiting review on the PC. Check in a multi-dog appointment on the phone. Leave the PC Calendar open, then check its Whiteboard and POS.",expected:"Both devices show the same check-in and arrival order for every dog on the ticket after the next refresh. The unrelated edit stays available for review."},
 {id:"94",section:"LOCAL DATABASE AND SYNC",title:"Reopen PoodleMeIn During a Hosting Outage",steps:"Sign in, wait for Ready offline, then close the installed app. During a simulated 503 or gateway outage reopen it while the saved session is valid. Check in a prepared appointment, restore service and verify sync.",expected:"The installed PoodleMeIn icon opens the saved app. A device without an offline copy still needs the server. A sign-in or access denial still appears."},
 {id:"93",section:"POS & PICKUP",title:"Phone Ticket Header and Pickup Popup",steps:"Open a ticket on a phone. Check the order number and close button on top, then open the lower-right actions menu to see the ticket number. Send two messages on the same ticket and check the time beside the message icon. Under appointment message settings, switch Ready for Pickup popup between Today only and All ready for pickup.",expected:"The phone shows the first sent text or email time. Today only is the factory setting and uses the time the pet was marked ready at the shop. All includes outstanding notices from previous days."},
 {id:"92",section:"MESSAGING",title:"Filter Campaign Messages",steps:"In Messaging clear All, then select Campaigns. Repeat from a customer's POS Messages tab. Select All again.",expected:"Campaigns shows campaign texts and emails with their delivery status. POS shows only that customer's history. All restores the combined history."},
 {id:"91",section:"CAMPAIGN BUILDER",title:"Follow and Test a Campaign’s Appointment Timer",steps:"Choose Are you on your way?, select Text, and set 15 minutes after the appointment. Follow the connected steps, save and activate. With automatic messaging enabled, compare an overdue open appointment with a checked-in or cancelled one. Also try a reminder two hours before a visit and a past activity check measured in minutes.",expected:"The eligible appointment receives the campaign on the first delivery run after it is due. A repeat run skips an existing delivery. Checked-in and cancelled visits are skipped. An existing campaign using the shop schedule keeps its timing."},
 {id:"90",section:"CAMPAIGN BUILDER",title:"Find the Shop’s Marketing Limit",steps:"Open a campaign and read the limit under Then send. Select Find as a manager, then as a shop admin. As admin, change the limit to two per day and save. Close the popup and reopen the campaign. Restore the original limit after testing.",expected:"The factory limit reads one marketing message per customer in any seven-day period. Managers can review it. Only the shop admin can save changes. The campaign reflects the saved limit and keeps any draft edits."},
 {id:"89",section:"CAMPAIGN BUILDER",title:"Schedule a Marketing Message",steps:"Enable Marketing message, choose start and end dates, then test a specific time, a lunch window and shop closing. Save and reopen the draft. Check all four campaign actions on a phone.",expected:"Marketing delivery follows the location’s clock and inclusive date range. Lunch respects both times. Closing uses special hours and skips closed days. The four compact actions share one row."},
 {id:"88",section:"CAMPAIGN BUILDER",title:"Choose a Saved Campaign or a Template",steps:"Open Settings → Campaign Builder. Under Start with, choose a saved campaign from Your Campaigns, then select a starting message from Templates.",expected:"Your Campaigns opens the saved campaign and its rules. Templates starts a new draft. OR separates the choices on desktop and phone. Add a check and switch Customer activity between Appointment date and Another campaign. Verify the campaign selector enables in place, all timing fields and Remove check stay aligned, and adding checks leaves the campaign actions in place."},
 {id:"87",section:"PHONE POS",title:"Find the Ticket Number on a Phone",steps:"Open a checked-in ticket on a phone. Check the customer buttons, arrival number, visit controls and close button. Tap the ticket actions (⋯) menu and compare its ticket number with the same ticket on desktop.",expected:"The top row shows the arrival number without the word Order. The check-in, completion, call and text controls share the row below. The menu shows the POS ticket number."},
 {id:"86",section:"LOCAL DATABASE AND SYNC",title:"Share Check-In During an Internet Outage",steps:"While online, sign in on both devices at the same shop and open the cloud icon in the blue menu. On both select Enable Shop Device Sharing. On one, an owner or manager selects Use This Device as Shop Host. Wait for Connected to Shop Host. On the same Wi-Fi, disconnect the internet while leaving PoodleMeIn open. Check in the same test dog on the front desk and observe the open POS and Calendar on the other device. Reconnect both and verify the appointment after reopening. Repeat with a phone or tablet as host.",expected:"Connected devices see the check-in during the outage. The originating device sends its pending edit to PoodleMeIn with its original employee identity after reconnecting. The host must stay awake with PoodleMeIn open."},
 {id:"85",section:"LOCAL DATABASE AND SYNC",title:"Check POS and Calendar on Two Devices",steps:"Sign in to the same shop in two independent browser profiles. Wait for each device’s offline copy to be ready. Open today’s Calendar and the same saved ticket on both. Slow the connection on the second device and reopen each screen. On the first device assign a bather and move the appointment. Leave the second screen open. Disconnect the second device, make a supported edit, then reconnect with PoodleMeIn open.",expected:"Prepared records open from the device. The open Calendar and POS receive saved changes in the background. Offline changes upload automatically when the connection returns. An unprepared device or a date outside its prepared range needs an online read."},
 {id:"84",section:"POS AND FAMILY PET COLORS",title:"Compare paper ruling and preview pet colors",steps:"Open a four-dog POS ticket. Compare occupied and blank line heights. Check the whole pet tab, Notes section, Customer → Pets row and VIP selectors and sections. Open Purchase History, Calendar and Whiteboard. Under Settings → Calendar & workflow → Family pet colors change a swatch, turn history off, and turn POS items and Calendar on individually. Save, reopen and verify. Restore factory pet colors and choices, then save.",expected:"Blank and occupied lines use the same compact spacing. Family tints repeat green, blue, purple and pink. History shows them by default. Calendar uses appointment colors and POS uses its gray headers and alternating service lines by default. Each optional switch affects its own view. Whiteboard keeps its original appearance throughout."},
  {id:"82",section:"GROOMING NOTES",title:"Quick Picks and family colors",steps:"Open a four-dog family in POS and Notes. View one dog alone. Choose #7 Body and type a new phrase on a separate line. Save and open another dog's Body choices. In the Quick Picks library clear the choices, save, then restore factory choices and save.",expected:"Each dog keeps its pastel color when shown separately. The pick appears directly in Body and the new phrase becomes available within the business. Clearing and restoring choices preserves existing notes. POS Notes has no manual seven-stage timer."},
  {id:"83",section:"SCHEDULE",title:"Open and close staff tasks",steps:"In Schedule click Task beside Employees. Click Task again, reopen it, and use the top-right ×. Compare the list for a manager and an employee.",expected:"Each click toggles the task window. Closing returns to the schedule. Staff see tasks according to their existing access."},
  {id:"81",section:"DECEMBER 1 — GROOMING NOTES AND CALENDAR",title:"Customer and Pet Note Visibility",steps:"Open Edit Pet and POS → Notes. Under Settings → Calendar & Workflow → Customer / Pet Profiles enable Pet Permanent Notes, save, and reopen the notes.",expected:"Factory settings show Customer Permanent Notes and Today’s Grooming Notes. Pet Permanent Notes appear after the business enables them. Hiding the field preserves its saved text."},
  {id:"79",section:"DECEMBER 1 — GROOMING NOTES AND CALENDAR",title:"Book, Edit and Reuse a Dog’s Grooming Notes",steps:"Book a dog whose saved usual cut differs from its last groom. In POS → Notes, select that dog. Repeat with a dog that has a previous groom and no saved usual cut. Type a change directly into Body, then reopen the ticket. Click a dated grooming record once.",expected:"At booking, the first dog receives its usual cut and the second receives its last groom. Body, Face/TBF, Ears, Tail and Special Notes accept direct typing. The edit persists. One click copies all six fields into today’s notes for that dog. The historical visit keeps its original instructions."},
  {id:"80",section:"DECEMBER 1 — GROOMING NOTES AND CALENDAR",title:"Close the Calendar Right-Click Menu",steps:"In Day, right-click an appointment. Click the × in the upper-right corner. Right-click an empty time slot and repeat.",expected:"The menu closes immediately in both places. The appointment and time slot stay as they were."},
  {"id": "70", "section": "NOVEMBER 30 — POS AND CALENDAR", "title": "Tickets Opens With an Unfinished Draft", "steps": "Leave a test ticket draft without a customer, keep a saved appointment for the same day, then open Tickets from the blue menu. Open the saved ticket and return to the list.", "expected": "The list and ticket both open. The draft and saved ticket remain accessible."},
  {"id": "71", "section": "NOVEMBER 30 — POS AND CALENDAR", "title": "Split Tip Across Two Dogs", "steps": "On a test ticket assign Astro’s prep and bath to two employees and assign a third to his package. Assign three other employees to Oreo’s prep, bath and groom, with the groomer also assigned to his package. Open Split Tip, enter $100 and select Equal Split. Save and reopen.", "expected": "All six people appear once. Four receive $16.67 and two receive $16.66. Saved shares add up to $100."},
  {"id": "72", "section": "NOVEMBER 30 — POS AND CALENDAR", "title": "VIP Enrollment and the $1 Activation", "steps": "Use a test family with Gizmo and Harley. Select each to see separate plan choices. Mark Harley Not Eligible, enter a reason and check his pet profile. Enroll only Gizmo, sign his agreement and click Finish enrollment. Reopen Items.", "expected": "The reason appears on Harley’s profile. Only Gizmo receives one $1 activation line. An $80 groom becomes $81 before tax."},
  {"id": "73", "section": "NOVEMBER 30 — POS AND CALENDAR", "title": "Staff and Arrival Order Across Views", "steps": "Check in a two-dog test ticket. Compare its arrival order on POS, Calendar and Whiteboard for the same date. Assign prep and bath on POS, then change one assignment on Whiteboard. Toggle off a dog with started work, cancel, then repeat and restore the dog.", "expected": "All views agree on order and the employee for each dog and role. Removing started work shows a red warning. Restoring the package restores its assignments."},
  {"id": "74", "section": "NOVEMBER 30 — POS AND CALENDAR", "title": "Open Ticket Visibility", "steps": "Under Settings → Calendar & Workflow → POS Ticket Layout select Follow Calendar & Tickets. Open a ticket and visit Map, Day, Week, Tickets and Inventory. Return to Day. Repeat with Keep Ticket in View.", "expected": "The factory option hides the ticket in Inventory and restores it on return. Keep Ticket in View keeps it visible in Inventory too. Both options have examples."},
  {"id": "75", "section": "NOVEMBER 30 — POS AND CALENDAR", "title": "POS Customer Windows and Item Layout", "steps": "Open a multi-dog ticket. Open Messages, Notes, VIP, Account & Rewards and Report Card. Move each window. Click the same tab again to close it. Check VIP and Messages by name. In Messages verify that the ticket customer, composer, and history fit inside the movable window. Inspect Items with a promoted service configured.", "expected": "Messages opens for the ticket customer. Each window leaves Items accessible. The header fits the date controls and photos, the time has no Local badge, offers appear beside Offer Today and compact dog headers and closely spaced pastel rows restart under each gray dog header."},
  {"id": "76", "section": "NOVEMBER 30 — POS AND CALENDAR", "title": "Calendar Grid and Desktop Actions", "steps": "Open Day on a desktop. Check employee and asset headings, scroll to the last time slot, then single-click and double-click a booking and an available time.", "expected": "Names appear above the grid. Shading shows hours. The last slot is reachable. Double-click opens the booking or starts a ticket in the available slot."},
  {"id": "77", "section": "NOVEMBER 30 — POS AND CALENDAR", "title": "Window Size and Reorder Menu", "steps": "Launch the installed desktop app with fresh window preferences. Resize and move it, close it and reopen. Open Reorder Menu, move an item, save and reopen.", "expected": "On supported desktops the first launch fills the available screen and subsequent launches restore the chosen size and position. Menu dividers or colors distinguish rows and the saved order persists."},
  {"id": "78", "section": "NOVEMBER 30 — POS AND CALENDAR", "title": "Separate Search Destinations", "steps": "Right-click the blue menu, open Search and type customer agreements. Open the matching result and clear the search. In Settings search for no-show. Click the ordinary Search calendar and POS item search boxes.", "expected": "The menu search filters to the agreement destination. Settings finds the message control. Only a selected destination gets the temporary search highlight."},
  {
    "id": "01",
    "section": "START HERE — EVERYDAY SHOP WORK",
    "title": "Clicking a dog's name — the reported error",
    "steps": "Open Day, open a test POS ticket, and click Test Gizmo's name. Use a dog with an assigned grooming package. Click again to remove that package, then again to add it.",
    "expected": "no saved-information error. The assigned package toggles without duplicating its items. Separate extras, products and other dogs' packages remain. Existing grooming history is preserved. Pet-name clicking adds/removes the package; editing the dog remains in the pet editor."
  },
  {
    "id": "02",
    "section": "START HERE — EVERYDAY SHOP WORK",
    "title": "Complete forms and clear hints",
    "steps": "Open a new POS ticket before choosing a customer. Open a customer and pet editor. Open a question-mark hint, then dismiss it with Escape. On POS, hover over Timing and Order. Follow each Find direction in Settings.",
    "expected": "the established form structure appears before its information arrives. Opening an editable form does not select an input automatically; PIN authorization is the exception. Hints explain the field, keep it visible and disappear when dismissed. Timing points to Booking Rules → Default Appointment Timing. Order points to Appointment Appearance → Appointment Details → Arrival Order. Test your highlight color under Settings → Calendar & Workflow → Helpful hints, then refresh."
  },
  {
    "id": "03",
    "section": "START HERE — EVERYDAY SHOP WORK",
    "title": "Reorder Menu and Search",
    "steps": "Right-click the blue menu, choose Reorder Menu, move two items and save. Refresh. Open Search, search for Rewards, follow the customer account result, then search for a different item.",
    "expected": "menu order survives refresh. Search keeps its wording and remains open until you close it with X. You can move its window. It finds working modules/fields, not merely Settings. Multiple destinations let you choose; the destination uses the current customer where applicable and highlights the requested field."
  },
  {
    "id": "04",
    "section": "START HERE — EVERYDAY SHOP WORK",
    "title": "Customer information and family contacts",
    "steps": "Open Customer Profile → Details. Enter three phone contacts and add another. Try creating another customer with the same primary phone, then a different phone with the same name/email.",
    "expected": "family contacts remain on that customer's account. Matching phone numbers prevent duplicate customer creation; matching names/emails alone do not. New customers require a phone. Save and reopen to verify persistence."
  },
  {
    "id": "05",
    "section": "START HERE — EVERYDAY SHOP WORK",
    "title": "Notes and grooming history",
    "steps": "Enter Customer Notes and Today's Grooming Notes for Test Gizmo. Reopen the dog through Customer Profile and through the POS ticket. Review an older appointment too.",
    "expected": "Customer Notes and appointment-specific grooming notes appear in their intended places. Today's Grooming Notes may use the shorter Grooming Notes label where space is limited. The floating pet notes show appointment grooming notes. Earlier dates remain distinguishable and are not overwritten by today's edits. Earlier free-text instructions stay visible with their explanation; Historical notes explain unmatched imported customer notes."
  },
  {
    "id": "06",
    "section": "START HERE — EVERYDAY SHOP WORK",
    "title": "Transfer a dog without losing history",
    "steps": "Transfer Test Gizmo from Test Maria to Test John, then open a ticket from before the transfer. Transfer the dog back.",
    "expected": "one current owning family at a time. Old tickets still open and retain their original customer and history. Family contacts do not automatically become separate owners/accounts."
  },
  {
    "id": "07",
    "section": "START HERE — EVERYDAY SHOP WORK",
    "title": "Agreement Settings and customer forms",
    "steps": "Open Customers → Agreement Settings. Try X, Full Size and Restore Size. Reopen it and try a protected change.",
    "expected": "the window stays above the other windows, its controls work, and authorization opens the PIN module when required. Helpful explanations remain readable. Test intake or VIP forms with fictional information; delivery of signed copies requires connected email."
  },
  {
    "id": "08",
    "section": "START HERE — EVERYDAY SHOP WORK",
    "title": "Complete one ordinary visit",
    "steps": "Book both test dogs, assign services and employees, confirm, check in, mark ready, record a test payment and close. Reopen the ticket from history.",
    "expected": "the dogs, service assignments, notes and amounts remain correct. Check-in/ready undo actions affect the intended ticket. Closing requires settlement; the closed ticket has no balance due. History opens normally."
  },
  {
    "id": "09",
    "section": "BOOKING AND CUSTOMER COMMUNICATION",
    "title": "Online availability",
    "steps": "Review each test service, employee and resource's online availability and online-booking classes. Open the customer portal and search for a visit.",
    "expected": "only eligible online services/resources/employees appear, within their shop's schedule. Factory availability favors resources; tenants can change this. New service online availability defaults off, while existing selections are preserved. A shop location is required on public booking links."
  },
  {
    "id": "10",
    "section": "BOOKING AND CUSTOMER COMMUNICATION",
    "title": "Accepted versus Confirmed",
    "steps": "Submit a portal request and accept it as staff. Then record that the customer confirmed attendance.",
    "expected": "shop acceptance shows Accepted. The customer's confirmation changes the appointment to Confirmed and stops further confirmation requests. A booking notice is separate from asking the customer to confirm attendance."
  },
  {
    "id": "11",
    "section": "BOOKING AND CUSTOMER COMMUNICATION",
    "title": "Confirmation schedule and moving a visit",
    "steps": "Review Settings → Communications and the tenant's confirmation schedule. Move a confirmed test appointment. Try the choice not to request confirmation again, then test the other choice on a separate appointment.",
    "expected": "declining a new request keeps it Confirmed. Requesting one starts the appropriate new confirmation process. Old appointment-time requests do not continue. The appointment-change notice remains separate. Factory request timing is 7, 5, 3 and 2 days before at 9 AM, plus appointment morning at 7 AM when still before the visit; tenants can edit it."
  },
  {
    "id": "12",
    "section": "BOOKING AND CUSTOMER COMMUNICATION",
    "title": "Customer-selected reminders and editable messages",
    "steps": "In the portal, choose more than one reminder and a time for each. Review the tenant's ready-for-pickup, reminder, rebooking, review-request and other message wording. Save a harmless wording change and reopen it.",
    "expected": "selected reminders and tenant wording persist. Messages use the correct dog, appointment date and time. Actual delivery is WAITING FOR CONNECTION unless the relevant email/text service is configured."
  },
  {
    "id": "13",
    "section": "BOOKING AND CUSTOMER COMMUNICATION",
    "title": "Failed email and manual resend",
    "steps": "With connected email, use a controlled test that produces a genuine bounced/failed confirmation. Open its appointment, correct the email, then later test manual resend.",
    "expected": "staff see useful guidance; a corrected address can trigger a new applicable confirmation. Staff can request another reminder outside the normal intervals. Uncertain delivery is not blindly resent. Do not use somebody else's address for this test."
  },
  {
    "id": "14",
    "section": "BOOKING AND CUSTOMER COMMUNICATION",
    "title": "Customer portal, unfinished booking and waitlist",
    "steps": "Edit a test customer's contact/pet details and view their appointments/agreements. Leave a booking unfinished, return and continue it. Add a waitlist request through the portal and through staff controls.",
    "expected": "saved choices return without creating duplicate appointments. Staff can see unfinished bookings for follow-up. Staff choose whom to contact from the waitlist; customers are not automatically promised the same opening."
  },
  {
    "id": "15",
    "section": "BOOKING AND CUSTOMER COMMUNICATION",
    "title": "Late cancellation",
    "steps": "Use a test appointment inside the tenant's cancellation window; factory notice is 30 hours. Request cancellation through the portal.",
    "expected": "a clear warning explains the tenant's rule. The booking stays in place for staff review, the request time is retained and the pending-cancellation appearance is applied. Staff can resolve it and waive a fee when authorized. Same-day time moves preserve the approved fee exception."
  },
  {
    "id": "16",
    "section": "BOOKING AND CUSTOMER COMMUNICATION",
    "title": "Report cards, birthdays and vaccination notices",
    "steps": "Save a report card and try the available send choices before/after closing. Check its closing policy, birthday settings and vaccination settings.",
    "expected": "report cards support email, text or both; factory closing behavior is automatic, with an ask-staff option. Birthday messages default on at 8 AM and use March 1 for February 29 birthdays in non-leap years, with tenant choices. Vaccination reminders default to eight weeks for active customers. Missing/expired vaccinations flag booking for review rather than automatically blocking it under factory rules. Actual sending requires connected services."
  },
  {
    "id": "17",
    "section": "MONEY, REWARDS AND INVENTORY",
    "title": "Deposit and Customer Credit",
    "steps": "Record a $45 test deposit, reopen the customer account and apply it to a later ticket.",
    "expected": "$45 appears in Customer Credit, stays available after an eligible reschedule, and is applied only once. Collecting a deposit is not reported as another grooming sale."
  },
  {
    "id": "18",
    "section": "MONEY, REWARDS AND INVENTORY",
    "title": "No-show fee and Balance Owed",
    "steps": "Use a test account with $20 credit and a $45 no-show/cancellation fee. Process the no-show without a usable connected card.",
    "expected": "credit covers $20 and the remaining $25 becomes Balance Owed. The next visit can collect that amount without counting it as a new service sale. Saved-card charging remains a separate payment-provider test."
  },
  {
    "id": "19",
    "section": "MONEY, REWARDS AND INVENTORY",
    "title": "Void and refund",
    "steps": "Void an unpaid test ticket using an authorized role and a reason. Try the same on a paid ticket. Refund a separate closed test sale.",
    "expected": "void retains history and the reason; paid tickets use refunds. Factory refunds are store credit unless the tenant enables cash. Refunded item tax and the refunded portion of commission are handled; performed work still counts in Productivity Report. Staff choose whether refunded merchandise returns to sellable stock."
  },
  {
    "id": "20",
    "section": "MONEY, REWARDS AND INVENTORY",
    "title": "Discounts and return visits",
    "steps": "Test a fixed-dollar discount across eligible items and as one discount line. Test a percentage discount. Use a qualifying repeat GR, FFT or FW visit within two weeks, plus a separate extra.",
    "expected": "a $10 discount totals $10, not $10 per item. The main grooming package qualifies for the configured return-visit offer; separate extras do not. Factory checkout-booked tiers are 10% within four weeks and 5% within six weeks. Same-date time changes preserve those discounts; date changes follow the approved removal rule. Competing eligible discounts use the larger discount rather than stacking by default."
  },
  {
    "id": "21",
    "section": "MONEY, REWARDS AND INVENTORY",
    "title": "Refer-A-Friend",
    "steps": "Review the tenant's referral offer, open it in the portal and link a fictional new customer to the referrer. Complete the qualifying visit.",
    "expected": "factory Give $10! Get $10! rewards are assigned to the right people once. Tenant choices can give each person a different reward, including a product, service or add-on."
  },
  {
    "id": "22",
    "section": "MONEY, REWARDS AND INVENTORY",
    "title": "Gift cards",
    "steps": "Sell a test gift card, fully pay/close its ticket, and redeem part of it using its code. Review print/email choices.",
    "expected": "purchase activation follows payment and closing; every redemption requires a code and reduces the remaining balance once. Anyone with the code can redeem under the factory rule. Email can go to the purchaser or another recipient. Factory refund policy is nonrefundable unless changed by the tenant."
  },
  {
    "id": "23",
    "section": "MONEY, REWARDS AND INVENTORY",
    "title": "Prepaid packages",
    "steps": "Create a test six-visit offer at the price you choose. Buy it, use one visit and close that visit's ticket. Test family-wide versus one-dog eligibility, and transfer some unused visits to Test John.",
    "expected": "visit deduction happens at closing. The package follows its own tax, commission, expiration and eligibility settings. Transfers preserve remaining visits and purchaser history. When keeping a one-dog balance with the original family, it can remain unused until another dog is assigned. Refunds require tenant permission and cover whole unused visits; gifted-visit refunds offer the approved recipient choice."
  },
  {
    "id": "24",
    "section": "MONEY, REWARDS AND INVENTORY",
    "title": "Tips and stock",
    "steps": "Add a $30 tip and assign $15/$10/$5 to three employees; test equal splitting on another ticket. Add a tip after closing. Sell merchandise and review stock and recorded cost.",
    "expected": "tips total correctly and use the original ticket closing date in employee reports. Stock subtracts at closing; a shortage warns but does not block the sale. Product cost is saved at closing so later cost edits do not rewrite past reports."
  },
  {
    "id": "25",
    "section": "STAFF, REPORTS AND AUTOMATION",
    "title": "Schedule, time clock and staff tasks",
    "steps": "Under Schedule, record a test shift, clock-in/out and a break. Make a manager correction with a reason. Click Task beside Employees. Create a staff task for a Customer Service Associate and give it a due date.",
    "expected": "corrected time and reason remain recorded. Owners/managers assign tasks under factory permissions; tenants can expand this. Overdue tasks appear and notify inside PoodleMeIn. Completing the task resolves applicable pending task follow-ups."
  },
  {
    "id": "26",
    "section": "STAFF, REPORTS AND AUTOMATION",
    "title": "Productivity Report",
    "steps": "Open Reports for a past day with six assigned service hours and eight clocked hours including a half-hour recorded break. Then review today/future dates.",
    "expected": "past productivity is 6 ÷ 7.5 = 80%. Today/future use scheduled hours. Durations estimate work; no employee stopwatch is required. Refunded performed services still count; cancelled, voided and no-show work does not. Work without an assigned employee is not credited to someone arbitrarily."
  },
  {
    "id": "27",
    "section": "STAFF, REPORTS AND AUTOMATION",
    "title": "Sales, accounts and other reports",
    "steps": "Compare your test tickets against Reports, including Reconciliation, Deposits, Account changes, Voids, refunds, gift cards, prepaid packages, stock/cost, memberships, customer outcomes and message results. Try CSV export and printing.",
    "expected": "sales, tax, tips and old-balance collections remain distinct. For example, $100 new services + $8 tax + $25 old balance means $133 collected but $100 new service sales. Tax reports count closed tickets. Paused VIP memberships are excluded from retained membership counts. Each report's dates and shop match your selection."
  },
  {
    "id": "28",
    "section": "STAFF, REPORTS AND AUTOMATION",
    "title": "Scheduled staff reports",
    "steps": "Open Reports → Scheduled staff reports. Configure one test report to your own email, then review daily/weekly/monthly options.",
    "expected": "scheduling stays off until configured. Missing monthly dates use the last day of the month. Missed reports use the settings that applied when each was due. Actual timed delivery and recovery after host downtime need the running host and connected email; do not mark those passed from the settings screen alone."
  },
  {
    "id": "29",
    "section": "STAFF, REPORTS AND AUTOMATION",
    "title": "Custom automatic rules and marketing limits",
    "steps": "Under Settings → Communications, create a small test rule that makes a staff follow-up task. Review service/package and VIP targeting, rule priority, existing-record choices, and message replacement choices.",
    "expected": "only matching records qualify. Enabling lets the tenant choose whether existing records qualify. Matching custom messages replace the selected standard message as configured. Factory marketing allowance is one per customer per week for rebooking/promotions; ordinary appointment messages are separate. These rules do not gain unauthorized automatic account or appointment-status changes."
  },
  {
    "id": "30",
    "section": "STAFF, REPORTS AND AUTOMATION",
    "title": "Customer conversations and follow-ups",
    "steps": "With OpenAI and messaging connected, send a test offer to your own phone and reply, “Not this month.” Try an appointment date/time question too.",
    "expected": "only that customer's relevant offer pauses. Conversation handling continues and remembers context. The offer resumes only if still relevant. Factory “next month” timing uses the original send date: 1st–22nd → next month's 1st; 23rd onward → next month's 15th, at 9 AM. An explicit customer date takes priority. Appointment answers use the saved dog's name, date and time. Without the connections, mark delivery/conversation tests WAITING FOR CONNECTION."
  },
  {
    "id": "31",
    "section": "STAFF, REPORTS AND AUTOMATION",
    "title": "Offline work and reconnecting",
    "steps": "While online, allow the test device to finish preparing its offline information. Stay on that same PoodleMeIn address. Disconnect internet, move a fictional appointment, review reports and try approved offline customer/service/package/schedule work. Close/reopen, then reconnect.",
    "expected": "available saved records remain usable, queued changes survive reopening and sync once. Pending appointment moves affect forecasts/planned reports; they do not invent payments or closed sales. Conflicts request review rather than silently overwriting somebody else's changes. Report history shows its saved-through date. Messages and external payments cannot actually send while offline."
  },
  {
    "id": "32",
    "section": "STAFF, REPORTS AND AUTOMATION",
    "title": "Location access, permissions and saved preferences",
    "steps": "Test a one-location business, then a test business with sharing groups. Sign in with an ordinary employee and an authorized owner. Review the same customer, reports and Whiteboard visibility.",
    "expected": "a one-location business does not require an unnecessary shop choice. Groups set in Settings → Locations & hours → Customer sharing control access. Restricted records remain restricted across screens. Whiteboard layout remains unchanged. Owner/developer access uses its authorized sign-in path; employee PINs remain bound to the selected verified business."
  },
  {
    "id": "33",
    "section": "STAFF, REPORTS AND AUTOMATION",
    "title": "Optional features and seven-stage care",
    "steps": "With developer access, review subscription feature choices and grants. For a test tenant with seven-stage care enabled, open Settings → Calendar & Workflow → Seven-stage care and edit an instruction.",
    "expected": "access follows the tenant's granted features. Instructions save without changing the seven approved stage names/order. This does not establish that subscription payment collection is connected."
  },
  {
    "id": "34",
    "section": "STAFF, REPORTS AND AUTOMATION",
    "title": "Import/export and Windows catalog correction",
    "steps": "Use Settings → Data & integrations → Starter library to review the approved catalog. If you already have a harmless supported sample import, preview its customer/pet links and notes before importing. Review an authorized tenant export.",
    "expected": "the unchanged reviewed catalog is accepted. Imports do not guess pet ownership from a name alone or duplicate already-linked source records. Exported business information excludes passwords/API secrets. The real 123Pet backup test remains tabled; do not treat it as completed by this check."
  },
  {
    "id": "35",
    "section": "LATEST FIXES — PIN AND PICKUP NOTICES",
    "title": "Employee PIN and Menu Order",
    "steps": "Sign out, right-click the blue menu, choose Reorder Menu, and move one item. Enter a regular employee PIN. Refresh after signing in. Under Schedule, have an authorized manager change a test employee PIN, then sign in with it.",
    "expected": "The Employee PIN form opens above other windows. The requested order saves after sign-in. PIN resets save without a database error. Owner/device verification and role permissions still apply."
  },
  {
    "id": "36",
    "section": "LATEST FIXES — PIN AND PICKUP NOTICES",
    "title": "Pickup Notices and Calling",
    "steps": "Mark a test appointment Completed. Move and resize Pickup Notices, scroll its list, and close it with X. Mark another appointment Completed. Try the dog-name link, Send Text, and the ⋯ or right-click menu. Try Call Customer, then Record Call Already Made only after the call.",
    "expected": "The header stays visible. Closing hides notices for five minutes by default; a new completion brings them back on refresh. Ready includes the shop-local date/time. Dog names open their POS. Calling opens the device calling app without falsely recording a completed call. Undo restores the previous status. Cancel Queued Text leaves the appointment Ready and stops its pending automatic text."
  },
  {
    "id": "37",
    "section": "LATEST FIXES — PIN AND PICKUP NOTICES",
    "title": "Templates and Readable POS Search",
    "steps": "Open Messaging → Message Templates. Create a reminder and insert Dog Names, customer and appointment details. In POS, type into Employee, Status and Search Items.",
    "expected": "Templates can be edited and found through blue-menu Search. Selected customers show their dogs. Searches filter as you type, and the item window shows readable names, descriptions and prices."
  }
,{"id":"38","section":"LATEST ADDITIONS — FIND AND TEST","title":"PrePaid Setup and Plain-Language Search","steps":"Packages → + PrePaid Package → Add PrePaid. Confirm the new offer form is already open. Enter a description, then type words from a service description into Each Visit Covers. Review both employee commission choices.","expected":"Typing filters the choices. Descriptions help identify the right service. Commission wording explains whether the calculation uses the package purchase price divided by visits, or the service’s regular price."},{"id":"39","section":"LATEST ADDITIONS — FIND AND TEST","title":"All Filters and Multiple Dogs","steps":"Packages → try All, Packages and PrePaid in different combinations, then Include Inactive. In Day, hover an appointment containing two dogs, open its POS, and move the pointer away.","expected":"All starts selected in combined lists. Individual filters may be combined. Every calendar block belonging to the open appointment stays highlighted, not just the dog clicked."},{"id":"40","section":"LATEST ADDITIONS — FIND AND TEST","title":"POS Header and Pickup Text Grace Period","steps":"Day → POS → check Arrived beside the check-in time. Complete a test visit. Before five minutes pass, use Undo Completion or change its status back in Whiteboard. Repeat and let the queue run using your own phone.","expected":"Arrived has an order icon and a larger number. Completion means Ready for Pickup, not checkout. Undo or changing away from Ready cancels the queued automatic text. Settings → Communications → Automatic appointment messages controls the delay and pickup behavior. A connected text provider is needed to verify delivery."},{"id":"41","section":"LATEST ADDITIONS — FIND AND TEST","title":"Reminder Templates and Saved Messages","steps":"Messaging → Message Templates → review the included reminders. Add or edit a text and an email. Insert customer name, dog names, appointment date/time and business details. Select your test customer and appointment, choose the template, then Insert Saved Message.","expected":"Dogs are visible beside the selected customer. Inserted fields use that customer and appointment. Inserting a template does not send it. Blue-menu Search finds Message Templates when you search Choose a Template or Insert Saved Message. Existing custom templates remain."},{"id":"42","section":"LATEST ADDITIONS — FIND AND TEST","title":"Floating Guide and Shared Feedback","steps":"Blue Menu → Testing Guide. Move and resize this window alongside Day or POS. Write feedback, save it, close with X and reopen. The PoodleMeIn owner can select Show Feedback From All Businesses.","expected":"The guide stays open when you navigate to other modules. Saved results return after refresh. Testers see their own business’s feedback; Owner/Developer can review both businesses together. Small screenshots expand without leaving the guide."}
,{"id":"43","section":"LATEST ADDITIONS — FIND AND TEST","title":"Owner/Developer — Create the Two Tester Businesses","steps":"Settings → Access & subscription → Subscription → PoodleMeIn platform access controls → Create business. Choose Start With Sample Records From, enter the new business name and owner details, and leave Use PoodleMeIn’s Text and Email Connection selected for testing. Open the new business and set fresh employee PINs under Schedule.","expected":"Sample customers, dogs, appointments, history, catalog and business settings are available in the new business. The original business stays unchanged. Your Owner/Developer account can open either business and see both sets of guide feedback. Existing source PINs and active sign-in sessions are not reused. Each business can use its own sending number and email connection later."}
  ,{"id": "44", "section": "LATEST ADDITIONS — FIND AND TEST", "title": "Split Tip — One Amount, Each Dog’s Team", "steps": "Settings → Tip Distribution → save Grooming percentages and a separate Full Wash split. Day → POS → Tip ($) → enter $60 → Split Tip. Try one worker, then two dogs with different Prep/Bath/Groom employees. Change the amount inside Split Tip, try Equal Split, % Split and manual amounts, then Save Tip.", "expected": "Both tip fields show the same amount. A sole worker receives the full tip automatically. % Split divides the tip equally by dog, then uses each dog’s work roles and saved service-type percentages. Save Tip records the amount and closes the window. Regular staff cannot change role settings."}
  ,{"id": "45", "section": "LATEST ADDITIONS — FIND AND TEST", "title": "Ready for Pick-Up — Reopen and Dismiss", "steps": "Day → right-click an empty calendar space → Ready for Pickup. Add Time Block remains available. Open a reminder’s ⋯ menu. Try Send Text and Call Customer with your own contact details. Dismiss after contact, and try dismissing when the customer called first.", "expected": "The selected Ready for Pickup menu option opens the reminder window even during its five-minute snooze. Actions float above the list. Dismissal hides that completion’s reminder on every device at the same location; it does not record a call or text or cancel a queued text. A new completion gets a new reminder."}
  ,{"id": "46", "section": "LATEST ADDITIONS — FIND AND TEST", "title": "Calendar — Copy, Cut and Paste a Family Appointment", "steps": "Day → right-click a test family appointment with two dogs → Copy Appointment. Right-click a new time → Paste Appointment. Cut the copied appointment and paste at another time. Check in the copied visit using In @.", "expected": "Both dogs are included. Copy creates a new visit without copied payments, tips or check-in status. Cut leaves the appointment in place until Paste succeeds. Booking checks still apply. Check-in updates POS status, time and arrival order together."}
  ,{"id":"47","section":"LATEST ADDITIONS — FIND AND TEST","title":"Customer Contacted — Record Time and Method","steps":"Ready for Pick-Up → ⋯ → Customer Contacted. Choose Phone Call, Text Message or Other, enter the time and a note such as Customer called us, then Save Contact. Open POS → History.","expected":"The reminder and history show the contact method and time. Saving this record does not send a message, place a call or mark an outgoing call as made. Dismiss Reminder still hides the notice across the location’s devices."}
  ,{"id":"48","section":"LATEST ADDITIONS — FIND AND TEST","title":"Automatic Sales Tax","steps":"Settings → Sales Tax → confirm the saved rate and automatic calculation. Open an existing unpaid appointment and add a taxable item, then an exempt item. Compare the tax with the saved percentage. Review a closed ticket.","expected":"Open appointments calculate tax from the saved rate. Exempt items, gift card purchases, tips, no-show fees and prior account balances do not add tax. Closed tickets retain their recorded tax. Authorized manual adjustments remain available."}
  ,{"id":"49","section":"LATEST ADDITIONS — FIND AND TEST","title":"Service and Package Updates — Choose Which Appointments Change","steps":"Create matching test appointments for today and next month. Services or Packages → edit that item → Where Should These Changes Apply? Try Future Appointments Only — Exclude Today, then Today and Future Appointments, and finally New Bookings Only. Check the results and any appointments listed for review. The same choices are available in Settings → Pricing for bulk and location price changes.","expected":"Future Only leaves today unchanged. Today and Future includes today’s unpaid tickets and later appointments. New Bookings Only leaves saved appointments unchanged. Closed and paid tickets retain their saved amounts. Employees, drop-off times and staff adjustments stay protected; conflicting appointments are listed for review."}
  ,{"id":"50","section":"LATEST ADDITIONS — FIND AND TEST","title":"VIP Updates — Benefits and Price Are Separate","steps":"Use a test member on a $40 VIP plan. VIP Memberships → edit the plan → add a benefit and change the plan price to $45. Select only Update Included Services for Current Members, then save and review that customer’s membership. Reopen the plan and select only Update Future Membership Charges for Current Members.","expected":"The first save updates that member’s included services while keeping the $40 price. The second applies the $45 future price without replacing the member’s included services again. Selecting both applies both; selecting neither keeps existing members’ terms. Paid charges, activation fees, billing dates and signed agreements stay unchanged."}
  ,{"id":"51","section":"LATEST ADDITIONS — FIND AND TEST","title":"Master Administration on the Current Site","steps":"Sign in with a PoodleMeIn Platform Owner or Developer PIN. Blue Menu → Master Administration (look under ⋯ if needed). In Businesses & Plans, choose a business and Open Business. Confirm its normal Calendar opens, then use Back to PoodleMeIn. Return to Master Administration → Features & Permissions. Finally switch to a regular employee PIN.","expected":"Both administration sections work within the current site. Business switching uses the selected business’s workspace, while Calendar and ordinary modules stay available. Master Administration disappears and closes when a regular employee signs in or the platform session ends. Existing Settings controls remain available with their existing permissions."}
  ,{"id":"52","section":"LATEST ADDITIONS — FIND AND TEST","title":"Arrival Order, Employee Search and Daycare","steps":"Settings → Calendar & Workflow → Appointment Appearance → Appointment Details → select Arrival Order. In Popup Content, include Arrival Order and place it beside the scheduled time. Check in a test appointment, then hover its appointment. Open POS → Items → search and select an employee on a package and on a service line. Add a Daycare service, then remove it.","expected":"Arrival order appears on the appointment and beside the time in the hover details, equally bold. Employee choices float above the ticket without stretching rows. Typing narrows the choices and selecting an employee updates the intended assignment. Daycare shows Added while the service is on the ticket. Removing it restores Not added unless daycare attendance was separately recorded."}
  ,{"id":"53","section":"LATEST ADDITIONS — FIND AND TEST","title":"One Appointment Appearance Across Views","steps":"Settings → Calendar & Workflow → Appointment Appearance → Appointment Details. Choose Dog Names, Scheduled Time and Arrival Order. Set Scheduled Time and Arrival Order to the same line and select Bold for both. Add or hide another detail and watch Appointment Preview, then save. Compare that appointment in Day, List and Tickets, and hover over it in each view.","expected":"The same selected information, line arrangement, bold text and saved colors follow the appointment. Hover shows the same family appointment details. Per-dog calendar placement, history controls and the POS form remain intact. Use Popup Content to choose and arrange the hover details separately."}
  ,{"id":"54","section":"LATEST ADDITIONS — FIND AND TEST","title":"Arrival Order, Texting and Pet Pictures","steps":"Day → POS → In @. Confirm Order fills immediately. Click the Order field and leave it unchanged; the number must stay. For an older checked-in visit with a blank Order, click In @ once to restore it. Before completion, click the text icon and prepare a message to your own number. After completion, confirm the icon opens Pickup Text Message. Right-click a pet’s name, or click its picture, upload a JPEG or PNG and select Use as Pet Picture. Close and reopen the appointment.","expected":"Check-in supplies the arrival number without changing the booked time. Leaving an untouched field does not clear it. Texting opens before pickup and does not mark the dogs ready. Saved photos return after reopening; Customer → Pets and Pets have the same right-click shortcut. Ordinary pet-name clicks still add or remove the assigned package. Sending requires a connected texting service."}
  ,{"id":"55","section":"LATEST ADDITIONS — FIND AND TEST","title":"Sign-In and Administration Recovery","steps":"Use PIN to switch employees. Then, with Owner or Developer access, open Master Administration → Businesses & Plans. If the connection fails, follow the message and use Retry; confirm the business controls remain accessible when their separate request succeeds.","expected":"If PoodleMeIn cannot save the new sign-in, it keeps the current employee signed in. An incomplete response explains that the screen could not load, rather than showing a programming error or claiming saved plans disappeared. Successful retries restore the plans. Permissions and business separation remain unchanged."}
  ,{"id":"56","section":"LATEST ADDITIONS — FIND AND TEST","title":"Readable Schedule and Compact Shift Editing","steps":"Schedule → choose a week and open an employee’s hours. Confirm the year appears above Employee and the days show dates such as Thursday 11/26. Enter new Start and End times, check and uncheck Day Off, and switch between selected dates and repeating weekly hours. Save a test shift and reopen it.","expected":"The editor stays compact. Start and End remain together, the fields stay in place, and typed times survive the toggles. Only the chosen dates or recurring weekday change. A week crossing New Year shows both years above Employee. Existing shop selection, date overrides and Called In Sick coverage remain available."}
  ,{"id":"57","section":"LATEST ADDITIONS — FIND AND TEST","title":"Employee Choices Follow the Appointment Date","steps":"Schedule → mark a test employee off on the appointment date. Open that appointment → POS → Items → the package’s Employee choice. Compare the list with employees working that day. Change the employee’s schedule back to working and check the open appointment again. If you use multiple locations, also check an employee scheduled at another location.","expected":"New planned assignments offer employees working at this location on the appointment date. Days off and other-location shifts are excluded. An employee already assigned remains visible and labelled if now off; no dog is silently reassigned. The list refreshes after schedule edits. Recording who actually performed a service remains separate."}
  ,{"id":"58","section":"LATEST ADDITIONS — FIND AND TEST","title":"Family Arrivals per Employee","steps":"Schedule → click an employee’s name → Booking & Access → set an Appointment Arrival Limit of 2 family appointments every 30 minutes. Using test customers, book two families at 8:30 and two more at 9:00 with that employee. Put two dogs on one family’s appointment. Try adding a third family at 8:30, and review Assign Unassigned and the customer booking choices.","expected":"Grooming appointments may overlap. The two-dog family uses one space. The next two families may arrive at 9:00 while earlier dogs are still being groomed. A third arrival within the full interval is refused or requires an authorized scheduling exception. Days off, blocked time and other-location conflicts remain protected. Saving a limit does not move existing appointments."}
  ,{"id":"59","section":"LATEST ADDITIONS — FIND AND TEST","title":"Compact Employee Editor","steps":"Schedule → click an employee’s name → Booking & Access. Review qualifications, access, PIN and online-booking choices. Confirm qualifications have no inner scrollbar. Find Sales / Outside Marketing under Access Role, then use the separate Location list to choose an actual business location. Save a harmless test edit and reopen the employee. Review the separate Employee Details and Pay & Commissions tabs.","expected":"The editor uses a compact layout with checkboxes beside their labels and related fields together. No Assigned Location is only a warning if a saved employee has no location, never a selectable option. Saved values return after reopening, and existing qualifications and permissions are preserved. Online-booking class choices and compensation keep their existing save actions."}
  ,{"id":"60","section":"LATEST ADDITIONS — FIND AND TEST","title":"Schedule Header and Date Format","steps":"Schedule → open an employee’s hours. Check Day Off in the header, then uncheck it and confirm Start and End retain their times. Read the help beside Called In Sick · Find Coverage. Settings → Calendar & Workflow → Schedule Editor → Date Format: choose YYYY-MM-DD, save and reopen the hours. Switch back to Month Day Year afterward.","expected":"Day Off stays in the header and the form stays in place. Find Coverage help explains that the action marks this employee off for the date and opens replacement suggestions for review before applying assignments. The factory header date reads November 27th, 2026; the alternate format reads 2026-11-27. Changing this display preference does not alter appointments or scheduled hours."}
  ,{"id":"61","section":"LATEST ADDITIONS — FIND AND TEST","title":"Employee Details — Contact and Employment Records","steps":"Schedule → click an employee’s name → Employee Details. Use fictional information to add a phone, email, address and emergency contact. Choose Employee or Independent Contractor, work arrangement, pay frequency and Payroll Employee Number. Save Employee, close and reopen the editor. Switch to Booking & Access to review qualifications, location, PIN and all online-booking classes.","expected":"Saved details return in the correct employee’s record. Personal information is available only to authorized managers. Existing imported details remain when unrelated fields are edited. Booking & Access includes the real service classes, their VIP choices and business-created classes. Changing Employment Type records your choice; it does not decide the person’s legal worker classification."}
  ,{"id":"62","section":"LATEST ADDITIONS — FIND AND TEST","title":"Pay & Commissions — Hourly Rates and Commission Rules","steps":"Schedule → click an employee’s name → Pay & Commissions. Review Hourly Rate, Base Service Commission, tips, hire date and commission rules. Enter test changes, switch to Employee Details and back, then Save Compensation. Close and reopen the employee.","expected":"The pay fields are easy to find, drafts survive switching tabs, and saved amounts return. Existing commission calculations and qualification approvals remain intact. Save Compensation saves these rules separately from Save Employee. These settings and earnings reports do not send pay or file payroll taxes."}
  ,{"id":"63","section":"LATEST ADDITIONS — FIND AND TEST","title":"Payroll Setup — Individual or Shared Pay Method","steps":"Settings → Payroll. Confirm Each Employee Has Their Own Pay Method is the factory choice. Schedule → click a test employee’s name → Pay & Commissions → choose and save an Employee Pay Method. Return to Settings → Payroll, select Use One Pay Method for Everyone and save a Shared Pay Method. Reopen the employee. Finally switch the business back to individual choices.","expected":"The shared method appears read-only in the employee record while that business choice is active. Switching back restores the employee’s saved individual choice. Other businesses are unchanged. This prepares pay methods only; no wages are calculated, money sent or tax returns filed. Existing hourly rates, commissions and recorded earnings remain intact."}
  ,{"id":"64","section":"LATEST ADDITIONS — FIND AND TEST","title":"Arrival Order After Sync and Saved-Change Review","steps":"Day → POS → In @. If the connection is interrupted, check the Order area, then keep PoodleMeIn open when the connection returns. Confirm the order updates without closing the appointment. If Review Offline Changes shows a warning, open it and read Saved Change and Current PoodleMeIn Record before choosing how to resolve the difference.","expected":"A check-in waiting to save says Waiting to Sync. Once confirmed, its assigned order appears in the open ticket, including other windows at the same location. Unsaved ticket edits stay intact. The review window opens above POS and Ready for Pick-Up, can be moved, and closes with X. Merely opening it does not retry, discard or overwrite a change."}
  ,{"id": "65", "section": "LATEST ADDITIONS — FIND AND TEST", "title": "Clock In/Out", "steps": "Blue Menu → Clock In/Out. Enter a test employee’s PIN and choose Clock In. Try Clock In again, then enter the same PIN and choose Clock Out. Open Schedule → Time Clock as a manager and find that employee.", "expected": "Both punches appear on one shift. A second Clock In explains that the employee is already in. The PIN clears after each attempt, and the employee using the POS stays signed in."}
  ,{"id": "66", "section": "LATEST ADDITIONS — FIND AND TEST", "title": "Install Poodle Me In on PC, phone or tablet", "steps": "Before entering a PIN, open Day. On a small screen open Calendar options (⋮). Select Install Poodle Me In and confirm the browser prompt. In an embedded preview, continue in the shop tab. On iPhone or iPad, use Share → Add to Home Screen.", "expected": "The browser tab shows the Poodle Me In favicon. The home-screen icon shows the Poodle Me In logo and name and opens the same shop. The installed app shows App installed in the same menu position."}
  ,{"id": "67", "section": "LATEST ADDITIONS — FIND AND TEST", "title": "Personalized Sales Tour and Training Lessons", "steps": "On the sales site, complete the questionnaire as a prospective business. Choose Build My Tour & Lessons, switch between Sales Tour and Training Lessons, then edit one priority and rebuild.", "expected": "Both outlines reflect the chosen work and priorities. The current release provides lesson outlines. Narrated videos are pending. If the sales site is awaiting hosting, mark Waiting for Connection."}
  ,{"id": "68", "section": "LATEST ADDITIONS — FIND AND TEST", "title": "Owner or Developer — Check the Separate Workspaces", "steps": "When the separate sites are available, open Development and Staging. Check the banner before signing in. In Master Administration select a sample business and open its workspace. Check the business name before opening an appointment.", "expected": "Development and Staging identify themselves and show the testing notice. Master Administration identifies the selected business. While the domains are awaiting activation, mark the hosted checks Waiting for Connection."}
  ,{"id":"69","section":"LATEST ADDITIONS — FIND AND TEST","title":"Helpful Hints, Find Directions and Customer Wording","steps":"Day → POS → hover over Timing and Order. Read the explanation, then follow Find to the related setting. Schedule → open a test employee → Pay & Commissions → check Hourly Rate. Messaging → preview a reminder for a two-dog family using your own contact details. Record any wording that was empty, confusing, or sent you back to the same field, with its module and label.","expected":"Timing leads to Booking Rules → Default Appointment Timing. Order leads to Appointment Appearance → Appointment Details. Pay guidance explains the amount per hour. Review the pet names, date and customer wording in the preview before sending."}
];
export const guideStatuses=["Not Tested","Passed","Needs Attention","Waiting for Connection"] as const;
export function guideBusinessText(text:string,name:string){return text.replace(/your test business|your shop|test business/gi,name).replace(/\btenants\b/gi,name).replace(/\btenant\b/gi,name);}

export const guideScreenshots:Record<string,{src:string;caption:string}>={
"65":{src:"/testing-guide/quick-clock.png",caption:"Blue Menu → Clock In/Out"},
"63":{src:"/testing-guide/payroll-setup.png",caption:"Settings → Payroll → Pay Method Assignment"},
"64":{src:"/testing-guide/offline-review.png",caption:"Blue Menu → Review Offline Changes → Compare Saved Changes"},
"61":{src:"/testing-guide/employee-details.png",caption:"Schedule → Employee → Employee Details"},
"62":{src:"/testing-guide/employee-pay.png",caption:"Schedule → Employee → Pay & Commissions"},
"60":{src:"/testing-guide/compact-schedule-editor.png",caption:"Schedule → Employee Hours → Day Off and Date in the Header"},
"23":{src:"/testing-guide/prepaid-packages.png",caption:"Packages → + PrePaid Package → Add PrePaid"},
"36":{src:"/testing-guide/pickup-notices.png",caption:"Pickup Notices → Dog Name, Send Text and ⋯"},
"37":{src:"/testing-guide/find-items.png",caption:"Day → POS → Items → Search Items"},
"38":{src:"/testing-guide/prepaid-packages.png",caption:"Packages → PrePaid Packages → Each Visit Covers"},
"40":{src:"/testing-guide/pickup-notices.png",caption:"Pickup Notices → Undo Completion"},
"41":{src:"/testing-guide/message-templates.png",caption:"Messaging → Message Templates"},
"49":{src:"/testing-guide/catalog-update-choices.png",caption:"Services or Packages → Edit → Where Should These Changes Apply?"},
"50":{src:"/testing-guide/vip-update-choices.png",caption:"VIP Memberships → Edit VIP Plan → Apply Changes to Current VIP Members"},
"51":{src:"/testing-guide/master-administration.png",caption:"Blue Menu → Master Administration → Businesses & Plans"},"52":{src:"/testing-guide/employee-picker-floating.png",caption:"POS → Items → Employee Choices Float Above the Ticket"},"53":{src:"/testing-guide/appointment-details.png",caption:"Settings → Calendar & Workflow → Appointment Appearance → Appointment Details"},"54":{src:"/testing-guide/pet-photo-editor.png",caption:"Day → POS → Right-Click a Pet’s Name → Photos"},"56":{src:"/testing-guide/compact-schedule-editor.png",caption:"Schedule → Employee Hours → Compact Shift Editor"},"58":{src:"/testing-guide/employee-arrival-limit.png",caption:"Schedule → Employee → Appointment Arrival Limit"},"59":{src:"/testing-guide/employee-editor.png",caption:"Schedule → Employee → Compact Employee Editor"}
};
