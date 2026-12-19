# Serena reader status

This is the supported diagnostic path for the current web UI. The older CardReader and export tools are not required.

On the Windows workstation with Node.js 20+ and the reader attached, run the following from Serena.

    npm run card:status

For a hosted instance supply the exact trusted website origin, replacing the example.

    npm run card:status -- https://hotel.example

Keep the terminal open. In check-in or a checked-in folio choose **Check reader**. Allow local access only for the trusted site. Stop with Ctrl+C. The service listens on 127.0.0.1 port 47831. It uses Windows PnP to check for the candidate 9915:1116 device. Verify by checking once unplugged and once connected with no card present. A detection cannot confirm card compatibility or lock access. No guest, reservation or card data is exchanged.

Continue issuing and returning cards in CardLock. Record each successful issue in the folio. Checkout in Serena cannot revoke access.

## Inventory check

Use a closed copy of the front desk database with Windows PowerShell and Microsoft ACE OLEDB 12.0. Supply the database password locally at the prompt.

    .\card-helper\Test-RoomInventory.ps1 -Database 'C:\Backup\CardLock.mdb'

The checker compares only room numbers and floors on a temporary copy. A match does not establish physical lock identifiers. Never replace the working front desk database with the one-room copy. Before enabling automatic issuance, obtain the matching vendor PMS interface documentation and confirm the configured inventory and physical reader with the installer.

## Open CardLock

Copy the working Windows shortcut as CardLock.lnk beside usb-status.mjs. The trusted site can POST /cardlock to open this fixed shortcut after check-in or from the folio. Windows handles the launch. Confirm the correct hotel in CardLock before issuing. See Trial.txt for hosted setup.
