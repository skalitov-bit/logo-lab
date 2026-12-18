# Logo Lab for BMW iDrive 7

Choose from 70 instrument cluster logos and fine-tune the position of each one using iDrive or the touchscreen. Logo Lab works alongside SpeedCAM and can also run on its own.

[Latest release](https://github.com/skalitov-bit/logo-lab/releases/latest) · [MGU Store catalog](https://github.com/skalitov-bit/logo-lab/releases/tag/catalog) · [Русская инструкция](README_RU.txt)

![Logo Lab menu](https://github.com/skalitov-bit/logo-lab/releases/download/speedcam_logo_lab%400.1.13/menu.png)

## Install or update

1. Add **skalitov-bit/logo-lab** as a GitHub source in MGU Store. If you installed an earlier version from **skalitov-bit/bmwcaminfo**, refresh both sources. Keep the SpeedCAM source if you use SpeedCAM.
2. Make sure **robertnisipeanu/idrive-apps** and **robertnisipeanu/mgu-store** are available. Refresh the catalogs and select Logo Lab.
3. The Store resolves cluster-render 0.5.7 or later and SpeedCAM Cluster Service 0.1.1 or later. A compatible service already installed for SpeedCAM can be reused. For a manual .mgu installation, install the dependencies separately.

## Choose a logo

Park in P and make sure all vehicle warnings remain visible. Choose a series with «Серия» and a logo with «Логотип» in the native BMW lists. Press «Положение» to adjust the logo directly on the main screen. The bottom bar switches to the movement controls. Press «Шаг» to change the step size or «Сброс» to restore the default position. Press «Сохранить» to save, or «Отменить» to undo the movements while keeping the selected logo in preview.

Use «Показ» to show or hide the logo. Each press saves the logo, position and visibility.

The preview shows placement within the cluster outline. The displayed coordinates refer to the instrument cluster. Logo Lab reuses an active 0x105 or 0x103 slot and supports automatic selection when parked. Actual output depends on the vehicle and its configuration. Version 0.1.13 was bench tested with simulated MGU services. In-car testing is pending.

## Project files

The app directory contains the Logo Lab JavaScript modules and menu definition. The release packages also include the runtime, shared SpeedCAM modules and generated graphics resources. The catalog generator uses the shared Cluster Service package published by the SpeedCAM project. The cluster render client is by Robert Nisipeanu under MPL-2.0.
