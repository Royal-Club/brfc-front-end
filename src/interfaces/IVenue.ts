interface IVenue {
    id: number;
    name: string;
    address: string;
    mapUrl?: string;
    active: boolean;
    createdDate: Date;
    updatedDate: Date;
}

export default IVenue;