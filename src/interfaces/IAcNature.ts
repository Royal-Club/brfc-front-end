import { AcNatureType } from "../components/Enum/AcNatureType";

interface IAcNature {
    id: number;
    name: string;
    code: number;
    // type: string;
    type: AcNatureType;
    slNo: number;
    /** What the nature covers, as set up with it. */
    description?: string;

}

export default IAcNature;