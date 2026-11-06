i would need a clothes management web app 
- that i would like to fully create with [technologie] backend 
- [technologie] frontend 
- postgres for the database

the main uses of the app would be clothes inventory (stock-in; accessories, top, bottom (clothes), shoes, handbag storage) and sales (with sale traces, automate sales and ticket generation) 

1 - the stock in would be about inserting data as :
- upper body clothes (like tshirt, shirt, blouse, tank top, polo, camisole, croptop, tube top, halter top, sweater, ...)
- lower body clothes (like pants, jeans, short, joggers, skirt ...)
- also shoes (here we would have a special parameter as shoe size; shoes, boots, heels, sneakers, stilettos ...)
- matching set/outfit, two-piece set, tracksuit ...
- and also accessories like handbag 

2 - we would have a storage list page and form
2 - a) the clothings would have parameters such as type (that i enumerated: upper, lower, shoes, ...) first and then models, colors, size (shoe size for the shoes type), and also we would need reference and price and count, id, name 

2 - b) those could have pictures or not, so we would have a column picture_link and the app would store the image name in the database according to the image that we would store inside a folder on the project (assets/images/stock/). We could give specific automated names to the image so we won t have ambiguity, else null 

2 - c) form for update 

2- d) delete part would be also an update but where the count would be set to 0 as we won t render product where product.count === 0 (neither on the inventory or the sale's page) so we still get a trace of the selled clothes and the details about it (mostly the price it was before being updated [this condition also applies for the update as the person already bought it for the price it was proposed before update]) 

2 - e) refrence is unique, unless the other one is already at product.count === 0 

3 - now let s talk about the sale's page:
- i would like this kind of ux,ui and user journey: 
a) we would have a div flex: 2 cards where the left part would be like flex-7/9 and the right part 2/9
b) on the left we would be able to choose our clothes, it would have filters and search input, the user would click on a clothe with its model and this would open a modal where he will choose the size, choose the count, the input for the price (prepopulated with its actual assigned price) and a button add to cart
c) on the right side the cart where we would have the list, as we also can unselect the clothes and a pay confirm button
- price is already assigned but we could have a reduction (that we will state on the ticket), so let s still put on an input, that auto populate with the actual price
- after payment it would generate an A6 ticket format from a printer 

4 - dashboard of total amount following by everyday of months, years, a following of 12 months
- total of the day 

5 - sales history