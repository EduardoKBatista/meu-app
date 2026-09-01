import { Component } from '@angular/core';
import { IonHeader, IonToolbar, IonTitle, IonContent, IonFooter, IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { MenuComponent } from '../menu/menu.component';
import {
  homeOutline,
  home,
  medkitOutline,
  notificationsOutline,
  personCircleOutline
} from 'ionicons/icons';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [IonIcon, IonFooter, IonHeader, IonToolbar, IonTitle, IonContent, RouterLink, RouterLinkActive, MenuComponent],
})
export class HomePage {
  constructor() {
    addIcons({
      homeOutline,
      home,
      medkitOutline,
      notificationsOutline,
      personCircleOutline
    });
  }
}
