# Keeping the shop running during an outage

## Prepare each device

Use the shop's secure PoodleMeIn address and an individual employee sign-in on each trusted device. Open the app while connected and wait for **Ready offline**. Open the date you need on the Whiteboard. In **Settings → Network & Offline Operations**, open the device controls and enable sharing on each device. An owner or manager chooses one awake device as Shop Host. Verify the host's connected count and the **Connected to Shop Host** indicator on the other devices. Run **Test offline readiness** on each. This read-only test checks the saved app and records on that device. It does not disconnect the shop.

Use the same private Wi-Fi or connected Ethernet network. A Windows PC can host. A phone or tablet acting as host must keep the app in the foreground and stay awake. A dedicated computer or Raspberry Pi display needs a current browser with service workers, IndexedDB and WebRTC. Use device screen locks, separate OS profiles and disk encryption to protect cached business records. Browser storage can be lost if a profile is deleted or site data is cleared. Protect the device containing pending changes until it synchronizes.

## What staff can do

| During the outage | When service returns |
| --- | --- |
| Open prepared appointments, edit supported bookings, customers, pets and ticket services, or check in a dog. | The device that recorded the change retries automatically under the original employee and location. A signed offline edit keeps its author after another employee takes over the PC. On reconnect the server rechecks device approval, employee access and record conflicts. Conflicting edits stay visible for review. |
| See supported edits to existing tickets across connected shop devices, including check-in, order and assignments. Read the prepared Whiteboard date. | Reopen the same ticket on both devices to check the confirmed status. New customers and newly created bookings become available shop-wide after cloud synchronization. |
| Clock in or out using a prepared employee session. | The server verifies the action. A previously prepared employee can use their PIN to switch on this same PC throughout an outage, including the next morning. Select the current employee’s name and Sign out to lock the PC. First-time sign-in, platform administration, manager approvals and per-action PIN security require a connection. |
| Queue a manual customer text or email with a prepared recipient. | The app checks the recipient again. A changed address, rejected message or uncertain delivery needs review. Check Communication History before starting a separate send. Queued and provider-accepted messages are distinct from confirmed sends. |
| Keep working on the grooming ticket. | Complete checkout, card authorization and payment recording online. Keep a shop receipt for money physically collected during the outage. Automated campaigns and external delivery require the server. |

## Shop network checks

- **Internet lost, Wi-Fi still working.** Keep the router, host and apps running. Check in a test dog and compare POS, Calendar and the prepared Whiteboard on a second device. Reconnect internet and verify the arrival order and a single saved check-in.
- **Cloud outage.** Try reopening the prepared app while the server is unavailable. A working Wi-Fi connection alone does not confirm cloud access.
- **Guest Wi-Fi, firewall or different networks.** If both devices reach the cloud but cannot link, check the network name, host role and connected count. A browser cannot identify a specific router or firewall rule. Have the shop network administrator check client isolation and permitted local connections. Keep security protections enabled.
- **Host restarts, goes to sleep or changes IP.** Observe the connection count. Devices can retain their own edits. Restore connectivity and reestablish the authenticated link before relying on shared views again. Starting a new browser-to-browser link during a complete cloud outage requires a separate local connection service, which this version does not install.
- **Concurrent or interrupted saves.** Change the same prepared record on two disconnected devices. Restore one device, then the other. Review the conflicting edit against the cloud copy. Interrupt a retry and confirm one recorded operation per original request.
- **Privacy and access.** Try a device from another shop and a non-manager trying to become host. Check denial. Offline access uses the most recently prepared identity. Permission changes made in the cloud take effect once the device reconnects and checks access.
- **Extended outage.** Check already-saved changes after restarting the device, signing in the next morning with a prepared PIN and signing back in online as the original employee. Keep all device profiles intact.
- **Support.** The downloaded network report contains connectivity results, counts, storage estimates and readiness status. It omits customer details, message text, device identifiers and credentials.

The shop host relays eligible ticket changes over encrypted browser connections. Each originating device retains its own durable queue. A shop server with its own database, unattended restart and offline device discovery would require an installed local service. The browser does not install or update such a service, change firewall rules or configure the router.
