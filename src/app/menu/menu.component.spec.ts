import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import {
  IonFooter,
  IonIcon
} from '@ionic/angular/standalone';

import { addIcons } from 'ionicons';
import {
  homeOutline,
  medkitOutline,
  notificationsOutline,
  personCircleOutline
} from 'ionicons/icons';

@Component({
  selector: 'app-menu',
  templateUrl: './menu.component.html',
  styleUrls: ['./menu.component.scss'],
  imports: [
    IonFooter,
    IonIcon,
    RouterLink,
    RouterLinkActive
  ]
})
export class MenuComponent {

  constructor() {
    addIcons({
      homeOutline,
      medkitOutline,
      notificationsOutline,
      personCircleOutline
    });
  }

}