export interface SceneChapter {
  id: string;
  number: string;
  title: string;
  shortLabel: string;
  startSec: number;
  endSec: number;
  description: string;
}

export const TOTAL_DURATION_SEC = 36.0;

export const SCENES: SceneChapter[] = [
  {
    id: 'light-joint',
    number: '01',
    title: 'Joint anzünden',
    shortLabel: 'Anzünden',
    startSec: 0.0,
    endSec: 2.4,
    description: 'SHANKZZ zündet sich zuerst den Joint mit dem Feuerzeug an und nimmt einen Zug.',
  },
  {
    id: 'spray',
    number: '02',
    title: 'Das Graffiti',
    shortLabel: 'Sprayen',
    startSec: 2.4,
    endSec: 6.5,
    description: 'Mit dem brennenden Joint im Mund sprüht er sein Piece an die weiße Backsteinmauer.',
  },
  {
    id: 'spotted',
    number: '03',
    title: 'Polizei entdeckt',
    shortLabel: 'Polizei',
    startSec: 6.5,
    endSec: 8.1,
    description: 'Blaulicht flackert in die Gasse, ein Polizist taucht auf und SHANKZZ lässt die Dose fallen.',
  },
  {
    id: 'escape',
    number: '04',
    title: 'Flucht & Joint fällt',
    shortLabel: 'Wegrennen',
    startSec: 8.1,
    endSec: 11.4,
    description: 'Beim Wegrennen fällt ihm der brennende Joint auf den Boden, während der Polizist heranrennt.',
  },
  {
    id: 'pov-double-take',
    number: '05',
    title: 'POV · Runter, Hoch, Runter & Aufheben',
    shortLabel: 'Doppelblick',
    startSec: 11.4,
    endSec: 19.5,
    description: 'Der Polizist schaut runter auf Hundekacke, Müll und Spritzen, wieder hoch zum Graffiti, dann nochmal runter und hebt erst dann den Joint auf.',
  },
  {
    id: 'pov-smoke-end',
    number: '06',
    title: 'POV · Ziehen & Nebel',
    shortLabel: 'Nebel',
    startSec: 19.5,
    endSec: 25.5,
    description: 'Er zieht am Joint, pustet dichten Rauch in den Raum und das Graffiti verschwimmt im Nebel.',
  },
  {
    id: 'pov-phone-zone7',
    number: '07',
    title: 'POV · Handy & Zone 7 App',
    shortLabel: 'Handy',
    startSec: 25.5,
    endSec: 36.0,
    description: 'Der Polizist öffnet sein Handy mit XNXX, Brazzers, OnlyChat und Zone 7, drückt auf die neue App und das Foto füllt 5 Sekunden den ganzen Bildschirm.',
  },
];

export function getActiveScene(timeSec: number): SceneChapter {
  for (let i = SCENES.length - 1; i >= 0; i--) {
    if (timeSec >= SCENES[i].startSec) {
      return SCENES[i];
    }
  }
  return SCENES[0];
}
