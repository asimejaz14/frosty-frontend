# Receipt printing setup

For the Xprinter XP-80T (80mm paper, USB and network) on a Windows till using Google Chrome.

The app runs in the cloud and can't reach the printer itself. Chrome on the till does the printing. Started with `--kiosk-printing`, Chrome prints straight to the Windows default printer, with no print window.

Do this once on each computer that prints.

## 1. Install the printer in Windows

1. Load the paper, turn the printer on, and connect it by USB. (For the network port, see the end of this page.)
2. Install the Windows driver for the XP-80T from Xprinter's website or the disc in the box.
3. Open **Settings > Devices > Printers & scanners** and check that the printer is listed.
4. Open the printer, then **Manage > Print a test page**. Don't continue until this prints.

## 2. Make it the default printer

1. In **Printers & scanners**, untick **Let Windows manage my default printer**. Otherwise Windows switches the default to whichever printer was used last.
2. Open the Xprinter, then **Manage > Set as default**.

## 3. Set the paper and the cutter

Open the printer, then **Manage > Printing preferences**. The names vary between driver versions.

- **Paper size:** the 80mm roll option, often shown as `80 x 297mm` or `72 x 297mm`.
- **Orientation:** portrait.
- **Cutter:** cut at the end of each document (or each page).
- **Cash drawer:** if one is connected to the printer, choose whether it opens on printing. It would open for item slips too.

Set the same values under **Printer properties > Advanced > Printing Defaults**, so they apply to every Windows user on the computer.

## 4. Create the Chrome shortcut

1. Right-click the desktop, then **New > Shortcut**.
2. Paste this as the location, with your own app address at the end:

   ```
   "C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk-printing --user-data-dir="C:\FrostyPOS" --app=https://YOUR-APP-ADDRESS
   ```

3. Name it **Frosty POS**.

| Part | What it does |
| --- | --- |
| `--kiosk-printing` | Prints without showing the print window |
| `--user-data-dir="C:\FrostyPOS"` | Gives the POS its own Chrome profile. Without it, the printing option is ignored whenever another Chrome window is already open |
| `--app=...` | Opens the POS in its own window, without tabs. Optional |

Always open the POS from this shortcut. In a normal Chrome window, the print window appears for every receipt.

To open it when the computer starts, press **Win + R**, enter `shell:startup`, and copy the shortcut into that folder.

## 5. Switch on printing in the app

1. Open **Frosty POS** from the shortcut and sign in. The new profile starts signed out.
2. Go to **Settings > Receipt printing** and select **Print a test**. It should print with no window, show both edges, and cut below the last line.
3. Switch on what this till should print:
   - **Print a slip when items are added**
   - **Print the receipt when an order is completed**

These switches are saved on this device only, and are off to begin with.

## What prints, and when

| Print | When | Contents |
| --- | --- | --- |
| Item slip | An item is added, or its quantity is raised | Customer name and table as the heading (whichever the order has), order number, date, the new items and quantities. No prices |
| Receipt | The order is completed | Restaurant name, order number, date, customer, table, all items, service charge, total, payment method, cash received and change |

- Items added within a second or two of each other share one slip.
- Removing an item or lowering a quantity doesn't print anything.
- The customer or table line is left out when the order doesn't have one.
- The restaurant name on the receipt is **Business name** in Settings.
- **To print again**, use the printer icons. They work even when the switches above are off:
  - next to an item on the order: that item only
  - next to **Take payment**: all items of a running order
  - **Print items** and **Print receipt** on a completed order
  - on the Orders list: the receipt of a completed order, or all items of a running one
- Items printed again are headed "Items, printed again", so the kitchen doesn't make them twice.
- **Printing happens on the device that makes the change.** An item added on a waiter's phone doesn't print at the till.

## If something is wrong

| Problem | Fix |
| --- | --- |
| The print window still appears | Close every POS window and open it again from the shortcut. Check that the shortcut has both `--kiosk-printing` and `--user-data-dir` |
| Nothing prints, and no window appears | Check that the Xprinter is the default printer, and that it isn't paused or offline. With no window, Chrome may have sent the job to another printer |
| It goes to the wrong printer | Do step 2 again. If Chrome still uses the old one, start it once without `--kiosk-printing`, choose the Xprinter in the print window and print, then go back to the shortcut |
| The right side is cut off, or the text is small | Choose the 80mm paper size in step 3, not A4 or 58mm |
| A long blank strip before the cut | The driver is feeding a fixed page length. Choose a roll or receipt paper size, or turn on the driver's option to skip blank space at the end |
| The paper isn't cut | Turn on the cutter in step 3 |
| The print is faint | Raise the density or darkness in the driver's preferences |

## Using the network port

Connect the printer to the router by cable. Hold the feed button while turning the printer on: the self-test page usually shows its IP address. In Windows, add a printer by **TCP/IP address** with that IP, using the Xprinter driver. Reserve the IP in the router so that it doesn't change. Then continue from step 2.
