import { currencyToCountryCode } from "@/utils/constants";
import { useMemo, useState } from "react";
import { FaFlag } from "react-icons/fa";

const Flag = ({ currencyCode }: { currencyCode: string }) => {
	const [failedCode, setFailedCode] = useState<string | null>(null);
	const flagUrl = useMemo(() => {
		const countryCode = currencyToCountryCode[currencyCode];
		return countryCode
			? `https://flagcdn.com/24x18/${countryCode.toLowerCase()}.png`
			: null;
	}, [currencyCode]);

	if (!flagUrl || failedCode === currencyCode) {
		return <FaFlag />;
	}

	return (
		<img
			src={flagUrl}
			alt={currencyCode}
			className='w-6 h-[18px] object-cover rounded-sm'
			onError={() => setFailedCode(currencyCode)}
		/>
	);
};

export default Flag;
