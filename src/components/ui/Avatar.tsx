import { UserAuth } from "@/context/AuthContext";

const Avatar = () => {
	const { user } = UserAuth();

	const avatarUrl = user?.avatar_url;
	const picture = user?.picture;
	const imageUrl =
		(typeof avatarUrl === "string" && avatarUrl) ||
		(typeof picture === "string" && picture) ||
		"";

	const nameParts = [user?.first_name, user?.last_name].filter(
		(part): part is string => typeof part === "string" && part.trim() !== ""
	);
	const fullName =
		typeof user?.full_name === "string" && user.full_name.trim() !== ""
			? user.full_name
			: nameParts.join(" ");
	const initials = fullName
		.trim()
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((word) => word.charAt(0).toUpperCase())
		.join("");
	const fallbackInitial =
		typeof user?.email === "string" && user.email
			? user.email.charAt(0).toUpperCase()
			: "?";

	return (
		<div className='bg-foreground rounded-full h-8 w-8 shadow-sm flex items-center justify-center font-bold text-sm text-background overflow-hidden cursor-default'>
			{avatarUrl || picture ? (
				<img
					src={imageUrl}
					alt={fullName || "Profile"}
					className='object-cover w-full h-full'
					referrerPolicy='no-referrer'
					crossOrigin='anonymous'
					onError={() => {
						console.error("Image failed to load");
					}}
				/>
			) : (
				<span>{initials || fallbackInitial}</span>
			)}
		</div>
	);
};

export default Avatar;
