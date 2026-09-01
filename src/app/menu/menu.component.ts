import { Component, OnInit } from '@angular/core';
import { IonFooter, IonIcon } from "@ionic/angular/standalone";
import { RouterLink, RouterLinkActive } from '@angular/router';
import { addIcons } from 'ionicons';
import {
  homeOutline,
  medkitOutline,
  notificationsOutline,
  personCircleOutline,
  documentTextOutline
} from 'ionicons/icons';

@Component({
  selector: 'app-menu',
  templateUrl: './menu.component.html',
  styleUrls: ['./menu.component.scss'],
  imports: [IonFooter, IonIcon, RouterLink, RouterLinkActive]
})
export class MenuComponent  implements OnInit {

  constructor() { 
    addIcons({
      homeOutline,
      medkitOutline,
      notificationsOutline,
      personCircleOutline,
      documentTextOutline
    });
  }

  ngOnInit() {}

}
