import { LightningElement, api, wire } from 'lwc';
import { getRecord, getFieldValue } from 'lightning/uiRecordApi';
import NOME from '@salesforce/schema/Contact.Name';
import EMAIL from '@salesforce/schema/Contact.Email';
import titulo from '@salesforce/label/c.ContatoCard_Titulo';
import carregando from '@salesforce/label/c.ContatoCard_Carregando';
import erro from '@salesforce/label/c.ContatoCard_Erro';

export default class ContatoCard extends LightningElement {
    @api recordId;
    labels = { titulo, carregando, erro };

    @wire(getRecord, { recordId: '$recordId', fields: [NOME, EMAIL] })
    contato;

    get carregando() {
        return !this.contato.data && !this.contato.error;
    }

    get erro() {
        return this.contato.error;
    }

    get nome() {
        return getFieldValue(this.contato.data, NOME);
    }

    get email() {
        return getFieldValue(this.contato.data, EMAIL);
    }
}
