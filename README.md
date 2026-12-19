# Logo Lab for BMW iDrive 7

Choose from 72 instrument cluster logos and fine-tune the position of each one using iDrive or the touchscreen. Logo Lab works alongside SpeedCAM and can also run on its own.

[Latest release](https://github.com/skalitov-bit/logo-lab/releases/latest) · [MGU Store catalog](https://github.com/skalitov-bit/logo-lab/releases/tag/catalog) · [Русская инструкция](README_RU.txt)

![Logo Lab 0.1.14 menu preview with MANHART](https://github.com/skalitov-bit/logo-lab/releases/download/speedcam_logo_lab%400.1.14/rhmi-main.png)

Version 0.1.14 adds X5 45E and MANHART. You can now choose the logo slot independently of the SpeedCAM banner.

## Install or update

1. Add **skalitov-bit/logo-lab** as a GitHub source in MGU Store. If you installed an earlier version from **skalitov-bit/bmwcaminfo**, refresh both sources. Keep the SpeedCAM source if you use SpeedCAM.
2. Make sure **robertnisipeanu/idrive-apps** and **robertnisipeanu/mgu-store** are available. Refresh the catalogs and select Logo Lab.
3. Logo Lab 0.1.14 requires cluster-render 0.5.7 or later and SpeedCAM Cluster Service 0.1.2 or later. For a manual .mgu installation, install the dependencies separately.

## Choose a logo

Park in P and make sure all vehicle warnings remain visible. Choose a series with «Серия» and a logo with «Логотип» in the native BMW lists. Press «Положение» to adjust the logo directly on the main screen. The bottom bar switches to the movement controls. Press «Шаг» to change the step size or «Сброс» to restore the default position. Press «Сохранить» to save, or «Отменить» to undo the movements while keeping the selected logo in preview.

Use «Показ» to show or hide the logo. Each press saves the logo, position and visibility.

Use «Слот» for automatic selection (0x105, then 0x103 if unavailable) or pin either slot. The selection is saved immediately. The applications share PANEL when both use the same slot. Otherwise Logo Lab uses SAIL. Changing the binding can briefly interrupt graphics while the renderer restarts. SpeedCAM 0.9.129 and 0.9.131 may report a slot as busy if the logo is already using it. While parked, turn off «Показ», wait for the slot to clear, select the slot in SpeedCAM and turn «Показ» on again. Simulated tests do not confirm that a vehicle accepts both scenes.

![Slot selection in the simulated BMW interface](https://github.com/skalitov-bit/logo-lab/releases/download/speedcam_logo_lab%400.1.14/rhmi-slots.png)

## Project files

The app directory contains the Logo Lab JavaScript modules and menu definition. The build includes the runtime, shared SpeedCAM modules and generated graphics resources. The catalog generator packages the shared Cluster Service from source if the base catalog is older. The cluster render client is by Robert Nisipeanu under MPL-2.0.
