import {
  ComponentFixture,
  TestBed,
  waitForAsync
} from '@angular/core/testing';

import { provideIonicAngular } from '@ionic/angular/standalone';

import { LembretesPage } from './lembretes.page';

describe('LembretesPage', () => {

  let component: LembretesPage;
  let fixture: ComponentFixture<LembretesPage>;

  beforeEach(waitForAsync(() => {

    TestBed.configureTestingModule({
      imports: [LembretesPage],
      providers: [provideIonicAngular()]
    }).compileComponents();

    fixture = TestBed.createComponent(LembretesPage);
    component = fixture.componentInstance;

    fixture.detectChanges();

  }));

  it('should create', () => {
    expect(component).toBeTruthy();
  });

});